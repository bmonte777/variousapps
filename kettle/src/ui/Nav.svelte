<script lang="ts">
  import { ui, type View } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const parent: Partial<Record<View, View>> = {
    preview: 'train',
    'programme-new': 'train',
    programme: 'train',
    exercise: 'library',
    'exercise-edit': 'library',
    session: 'progress',
  };
  const phoneParent: Partial<Record<View, View>> = { plan: 'more', body: 'more', equipment: 'more', settings: 'more' };
  const tabs: { v: View; label: string; icon: string }[] = [
    { v: 'today', label: 'Today', icon: 'today' },
    { v: 'train', label: 'Train', icon: 'train' },
    { v: 'library', label: 'Library', icon: 'library' },
    { v: 'progress', label: 'Progress', icon: 'progress' },
    { v: 'more', label: 'More', icon: 'more' },
  ];
  const side: { v: View; label: string; icon: string }[] = [
    { v: 'today', label: 'Today', icon: 'today' },
    { v: 'plan', label: 'Week plan', icon: 'plan' },
    { v: 'train', label: 'Train', icon: 'train' },
    { v: 'library', label: 'Library', icon: 'library' },
    { v: 'progress', label: 'Progress', icon: 'progress' },
    { v: 'body', label: 'Body log', icon: 'body' },
    { v: 'equipment', label: 'Equipment', icon: 'equipment' },
    { v: 'settings', label: 'Settings', icon: 'settings' },
  ];
  const cur = $derived(parent[ui.route.view] ?? ui.route.view);
  const curPhone = $derived(phoneParent[cur] ?? cur);
</script>

{#if ui.wide}
  <nav class="side" aria-label="Main">
    <div class="brand row">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M8.5 7.5a3.5 3.5 0 0 1 7 0M7.5 9h9l1.6 3.6a6.3 6.3 0 1 1-12.2 0z" /></svg>
      <span class="display" style="font-size:30px">Kettle</span>
    </div>
    {#each side as t (t.v)}
      <button aria-current={cur === t.v ? 'page' : undefined} onclick={() => ui.go(t.v)}><Icon name={t.icon} /> {t.label}</button>
    {/each}
  </nav>
{:else}
  <nav class="tabs" aria-label="Main">
    {#each tabs as t (t.v)}
      <button aria-current={curPhone === t.v ? 'page' : undefined} onclick={() => ui.go(t.v)}><Icon name={t.icon} size={24} />{t.label}</button>
    {/each}
  </nav>
{/if}
