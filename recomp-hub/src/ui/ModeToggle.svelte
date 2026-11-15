<script lang="ts">
  // Day / Night toggle — on every screen (in the page header). Cycles Auto → Day → Night.
  import { t } from '../lib/i18n.svelte';
  import { settings } from '../lib/settings.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  const label = $derived(settings.mode === 'auto' ? t('mode.autoLong') : settings.mode === 'day' ? t('mode.day') : t('mode.night'));
</script>

<button class="iconbtn" onclick={() => ui.cycleMode()} aria-label={t('mode.button', { m: label })} title={label}>
  <Icon name={settings.mode === 'auto' ? 'auto' : settings.mode === 'day' ? 'sun' : 'moon'} />
</button>
