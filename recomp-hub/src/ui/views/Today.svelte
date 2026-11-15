<script lang="ts">
  // Today (Phase 0): the layout of the combined day, with each slot saying which module fills it
  // and when. The real contents arrive with the modules (Phase 7 joins them up).
  import { GIST_KINDS, APP_NAME } from '../../lib/gistcheck';
  import { fmtDate, t } from '../../lib/i18n.svelte';
  import { gistState, overall } from '../../lib/synccheck.svelte';
  import type { ModuleId } from '../../lib/themes';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';
  import SyncPill from '../SyncPill.svelte';

  let now = $state(new Date());
  $effect(() => {
    const id = setInterval(() => (now = new Date()), 60000);
    return () => clearInterval(id);
  });
  const greet = $derived.by(() => {
    const h = now.getHours();
    return h < 5 ? t('today.night') : h < 12 ? t('today.morning') : h < 19 ? t('today.afternoon') : t('today.evening');
  });

  const slots: { mod: Exclude<ModuleId, 'today'>; title: string; note: string; phase: string; icon: string }[] = [
    { mod: 'shifts', title: 'today.sleep', note: 'today.sleepNote', phase: '1', icon: 'shifts' },
    { mod: 'workouts', title: 'today.workout', note: 'today.workoutNote', phase: '1', icon: 'workouts' },
    { mod: 'meals', title: 'today.meals', note: 'today.mealsNote', phase: '5', icon: 'meals' },
    { mod: 'recomp', title: 'today.log', note: 'today.logNote', phase: '2', icon: 'recomp' },
    { mod: 'tea', title: 'today.tea', note: 'today.teaNote', phase: '3', icon: 'tea' },
  ];
</script>

<div class="page">
  <PageHead title={greet} sub={`${fmtDate(now)} · ${t('today.sub')}`} />

  <div class="grid-wide-2">
    {#each slots as s (s.mod)}
      <button class="card mod-bar" style={`--mod:var(--m-${s.mod});text-align:left;cursor:pointer;color:inherit`} onclick={() => ui.go(s.mod)}>
        <div class="row" style="align-items:flex-start;gap:12px">
          <span class="mod-icon"><Icon name={s.icon} /></span>
          <div class="col grow" style="gap:4px">
            <div class="row between"><b style="font-size:17px">{t(s.title)}</b><span class="pill">{t('common.phase', { n: s.phase })}</span></div>
            <span class="muted small">{t(s.note)}</span>
          </div>
        </div>
      </button>
    {/each}

    <section class="card">
      <div class="row between"><b style="font-size:17px">{t('today.syncTitle')}</b><Icon name="sync" /></div>
      {#if overall() === 'none'}
        <span class="muted small">{t('today.syncNone')}</span>
      {:else}
        {#each GIST_KINDS as k (k)}
          <div class="row between"><span>{APP_NAME[k]}</span><SyncPill state={gistState[k]} /></div>
        {/each}
      {/if}
      <button class="btn small" onclick={() => ui.go('settings')}>{t('today.openSync')}</button>
    </section>
  </div>
</div>
