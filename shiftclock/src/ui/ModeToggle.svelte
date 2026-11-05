<script lang="ts">
  import { local, patchLocal, type Mode } from '../lib/settings.svelte';
  import Icon from './Icon.svelte';

  let { compact = false }: { compact?: boolean } = $props();
  const order: Mode[] = ['auto', 'day', 'night'];
  const label: Record<Mode, string> = { auto: 'Auto', day: 'Day', night: 'Night' };
  const icon: Record<Mode, string> = { auto: 'auto', day: 'sun', night: 'moon' };
  const next = () => patchLocal({ mode: order[(order.indexOf(local.mode) + 1) % 3] });
</script>

<button class="mode" class:compact type="button" onclick={next} aria-label="Display mode: {label[local.mode]}. Tap to change." title="Day / Night / Auto (follows the system)">
  <Icon name={icon[local.mode]} size={20} />
  {#if !compact}<span>{label[local.mode]}</span>{/if}
</button>

<style>
  .mode {
    min-height: 44px;
    min-width: 44px;
    padding: 0 12px;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--text);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-weight: 600;
    font-size: 13px;
  }
  .mode.compact {
    padding: 0;
    width: 44px;
  }
</style>
