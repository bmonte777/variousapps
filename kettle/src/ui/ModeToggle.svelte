<script lang="ts">
  import { settings } from '../lib/settings.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  const label = $derived(settings.mode === 'auto' ? 'Auto (follows the system)' : settings.mode === 'day' ? 'Day' : 'Night');
</script>

<button class="iconbtn" onclick={() => ui.cycleMode()} aria-label={`Display: ${label}. Tap to change`} title={`Display: ${label}`}>
  <Icon name={settings.mode === 'auto' ? 'auto' : settings.mode === 'day' ? 'sun' : 'moon'} />
</button>
