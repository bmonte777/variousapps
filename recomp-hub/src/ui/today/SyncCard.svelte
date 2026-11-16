<script lang="ts">
  // The three syncs at a glance (ShiftClock, Kettle and LucidField Gists), with a way to Settings › Sync.
  import { fmtDateTime, t } from '../../lib/i18n.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { recompSync, shiftsSync, workoutsSync } from '../../lib/syncrun';
  import { L } from '../../lib/tr.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
</script>

<section class="card syncc">
  <div class="row between"><b>{t('today.syncTitle')}</b><Icon name="sync" /></div>
  {#if !settings.githubToken.trim()}
    <span class="small muted">{L('Not connected yet: paste your GitHub token in Settings › Sync and tap Connect.')}</span>
  {:else}
    {#each [[t('nav.shifts'), shiftsSync], [t('nav.workouts'), workoutsSync], [t('nav.recomp'), recompSync]] as [label, st] (label)}
      {@const s2 = st as typeof shiftsSync}
      <div class="row between small wrap" style="gap:2px 10px"><span>{label}</span><span class="muted">{s2.message || t('sync.never')}{s2.lastSync ? ` · ${fmtDateTime(s2.lastSync)}` : ''}</span></div>
    {/each}
  {/if}
  <button class="btn small" onclick={() => ui.go('settings')}>{t('today.openSync')}</button>
</section>
