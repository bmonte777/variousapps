<script lang="ts">
  // Placeholder screen for a module (Phase 0). Says what the module will be, where it comes from,
  // when it arrives and how its data syncs.
  import { APP_NAME } from '../../lib/gistcheck';
  import { t } from '../../lib/i18n.svelte';
  import { moduleInfo } from '../../lib/modules';
  import { gistState } from '../../lib/synccheck.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';
  import SyncPill from '../SyncPill.svelte';

  let { id }: { id: string } = $props();
  const info = $derived(moduleInfo(id)!);
</script>

<div class="page" style={`--mod:var(--m-${id})`}>
  <PageHead title={t('nav.' + id)} />

  <section class="card mod-bar">
    <div class="row" style="align-items:flex-start;gap:14px">
      <span class="mod-icon"><Icon name={id} size={24} /></span>
      <div class="col grow" style="gap:6px">
        <p style="margin:0;font-size:17px">{t(`mod.${id}.desc`)}</p>
        <span class="muted small">{t('mod.placeholder')}</span>
      </div>
    </div>
  </section>

  <div class="grid-wide-2">
    <section class="card">
      <span class="label">{t('mod.from')}</span>
      <b>{info.source ?? t('mod.newBuild')}</b>
      <span class="label" style="margin-top:6px">{t('mod.arrives')}</span>
      <b class="num" style="font-size:28px">{info.multi ? t('common.phases', { n: info.phase }) : t('common.phase', { n: info.phase })}</b>
    </section>

    <section class="card">
      <span class="label">{t('mod.data')}</span>
      {#if info.sync}
        <span>{t('mod.syncsVia', { app: APP_NAME[info.sync] })}</span>
        <div class="row wrap">
          <SyncPill state={gistState[info.sync]} />
          <button class="btn small" onclick={() => ui.go('settings')}><Icon name="sync" size={18} /> {t('settings.sync')}</button>
        </div>
      {:else}
        <span>{t('mod.local')}</span>
      {/if}
    </section>
  </div>
</div>
