<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../lib/i18n.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import ModeToggle from './ModeToggle.svelte';
  import SubNav from './SubNav.svelte';
  let {
    title,
    sub = '',
    back = false,
    onback,
    actions,
    kicker = '',
  }: { title: string; sub?: string; back?: boolean; onback?: () => void; actions?: Snippet; kicker?: string } = $props();
  const inModule = $derived(ui.route.view === 'shifts' || ui.route.view === 'workouts' || ui.route.view === 'recomp' || ui.route.view === 'tea' || ui.route.view === 'meals');
</script>

<header class="col" style="gap:6px">
  <div class="topbar">
    {#if back}<button class="iconbtn" onclick={() => (onback ? onback() : ui.back())} aria-label={t('common.back')}><Icon name="back" /></button>{/if}
    <div class="grow col" style="gap:2px">
      {#if kicker}<span class="label">{kicker}</span>{/if}
      <h1 class="display">{title}</h1>
    </div>
    {#if actions}{@render actions()}{/if}
    <ModeToggle />
    {#if !ui.wide && ui.route.view !== 'settings'}
      <button class="iconbtn" onclick={() => ui.go('settings')} aria-label={t('nav.settings')} title={t('nav.settings')}><Icon name="settings" /></button>
    {/if}
  </div>
  {#if sub}<div class="muted small">{sub}</div>{/if}
  {#if inModule && !ui.wide}<SubNav />{/if}
</header>
