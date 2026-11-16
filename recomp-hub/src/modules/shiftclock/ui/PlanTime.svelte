<script lang="ts">
  import type { PlanSettings } from '../lib/models.ts';
  import { patchPlan, synced } from '../lib/settings.svelte';
  import TimeInput from './TimeInput.svelte';

  let { k, label }: { k: keyof PlanSettings; label: string } = $props();
</script>

<div class="field">
  <span>{label}</span>
  <TimeInput value={synced.plan[k] as string} {label} onchange={(v) => v && patchPlan({ [k]: v } as Partial<PlanSettings>)} />
</div>
