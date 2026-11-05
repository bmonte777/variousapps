<script lang="ts">
  import type { PlanSettings } from '../lib/models.ts';
  import { patchPlan, synced } from '../lib/settings.svelte';

  let { k, label, scale = 1, step = 1, min = 0, max = 1440, suffix = '' }: { k: keyof PlanSettings; label: string; scale?: number; step?: number; min?: number; max?: number; suffix?: string } = $props();
  const shown = $derived(Math.round(((synced.plan[k] as number) / scale) * 100) / 100);
  function change(e: Event) {
    const v = Number((e.currentTarget as HTMLInputElement).value);
    if (!Number.isFinite(v)) return;
    const clamped = Math.min(max, Math.max(min, v));
    patchPlan({ [k]: Math.round(clamped * scale * 1000) / 1000 } as Partial<PlanSettings>);
  }
</script>

<label class="field">
  <span>{label}</span>
  <span class="inp"><input type="number" value={shown} {step} {min} {max} onchange={change} />{#if suffix}<em>{suffix}</em>{/if}</span>
</label>

<style>
  .inp {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  em {
    font-style: normal;
    color: var(--muted);
    font-size: 13px;
    min-width: 24px;
  }
</style>
