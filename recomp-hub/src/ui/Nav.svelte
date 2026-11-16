<script lang="ts">
  import { t } from '../lib/i18n.svelte';
  import { MODULES, type ModuleId } from '../lib/themes';
  import { ui, type View } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import SubNav from './SubNav.svelte';

  const icon: Record<ModuleId, string> = { today: 'today', shifts: 'shifts', workouts: 'workouts', recomp: 'recomp', meals: 'meals', tea: 'tea' };
  const cur = $derived(ui.route.view);
</script>

{#if ui.wide}
  <nav class="side" aria-label={t('nav.main')}>
    <div class="brand row">
      <img src="./icon.png" width="36" height="36" alt="" style="border-radius:9px" />
      <span class="display" style="font-size:22px;min-width:0">{t('app.name')}</span>
    </div>
    {#each MODULES as m (m)}
      <button aria-current={cur === m ? 'page' : undefined} onclick={() => ui.go(m)} style={`--mod:var(--m-${m})`}><span class="tab-ic"><Icon name={icon[m]} /></span> {t('nav.' + m)}</button>
      {#if cur === m && (m === 'shifts' || m === 'workouts' || m === 'recomp' || m === 'tea' || m === 'meals')}<SubNav side module={m} />{/if}
    {/each}
    <div style="flex:1"></div>
    <button aria-current={cur === 'settings' ? 'page' : undefined} onclick={() => ui.go('settings' as View)}><Icon name="settings" /> {t('nav.settings')}</button>
  </nav>
{:else}
  <nav class="tabs" aria-label={t('nav.main')}>
    {#each MODULES as m (m)}
      <button aria-current={cur === m ? 'page' : undefined} onclick={() => ui.go(m)} style={`--mod:var(--m-${m})`}>
        <span class="tab-ic"><Icon name={icon[m]} size={24} /></span><span class="tl">{t('nav.' + m)}</span>
      </button>
    {/each}
  </nav>
{/if}
