<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../lib/i18n.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import ModeToggle from './ModeToggle.svelte';
  let { title, sub = '', back = false, actions }: { title: string; sub?: string; back?: boolean; actions?: Snippet } = $props();
</script>

<header class="col" style="gap:4px">
  <div class="topbar">
    {#if back}<button class="iconbtn" onclick={() => ui.back()} aria-label={t('common.back')}><Icon name="back" /></button>{/if}
    <h1 class="display grow">{title}</h1>
    {#if actions}{@render actions()}{/if}
    <ModeToggle />
    {#if !ui.wide && ui.route.view !== 'settings'}
      <button class="iconbtn" onclick={() => ui.go('settings')} aria-label={t('nav.settings')} title={t('nav.settings')}><Icon name="settings" /></button>
    {/if}
  </div>
  {#if sub}<div class="muted small">{sub}</div>{/if}
</header>
