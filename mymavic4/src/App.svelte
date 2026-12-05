<script lang="ts">
  import ProjectsView from './ui/ProjectsView.svelte';
  import PlanView from './ui/PlanView.svelte';
  import MissionsView from './ui/MissionsView.svelte';
  import ControllerView from './ui/ControllerView.svelte';
  import ConditionsView from './ui/ConditionsView.svelte';
  import SettingsView from './ui/SettingsView.svelte';
  import View3D from './ui/View3D.svelte';
  import Icon from './ui/Icon.svelte';
  import { settings, saveSettings, current, store, visibleProjects, PALETTES } from './lib/state.svelte';
  import { session } from './lib/session.svelte';
  import { isAndroid } from './lib/platform';

  const TABS = [
    ['projects', 'Projects'], ['plan', 'Plan'], ['view3d', '3D view'], ['missions', 'Missions'], ['controller', 'Controller'], ['conditions', 'Light & weather'], ['settings', 'Settings'],
  ] as const;
  type Tab = (typeof TABS)[number][0];
  let tab = $state<Tab>(store.currentId ? 'plan' : 'projects');
  const goto = (t: string) => (tab = t as Tab);

  if (!store.currentId && visibleProjects()[0]) store.currentId = visibleProjects()[0].id;

  // Day / Night / Auto and the named theme, applied to <html>.
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let systemDark = $state(dark.matches);
  dark.addEventListener('change', (e) => (systemDark = e.matches));
  const resolved = $derived(settings.theme === 'auto' ? (systemDark ? 'night' : 'day') : settings.theme);
  $effect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.palette = settings.palette ?? 'graphite';
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', resolved === 'night' ? '#1b1e23' : '#fbfbfc');
  });
  const MODES = [['day', 'sun', 'Day'], ['night', 'moon', 'Night'], ['auto', 'deviceDesktop', 'Auto (follows the system)']] as const;
  function setMode(m: 'day' | 'night' | 'auto') { settings.theme = m; saveSettings(); }
</script>

<div class="app" class:onmap={tab === 'plan' || tab === 'view3d'}>
  <header class="bar">
    <button class="brand" onclick={() => (tab = 'projects')} title="Projects">
      <span class="mark"><Icon name="drone" size={17} /></span><b>MyMavic4</b>
      {#if current()?.title}<span class="slash" aria-hidden="true">/</span><span class="proj">{current()?.title}</span>{/if}
    </button>
    <nav class="tabs" aria-label="Pages">
      {#each TABS.filter(([id]) => !(isAndroid && id === 'controller')) as [id, label]}
        <button class="tab" class:on={tab === id} aria-current={tab === id ? 'page' : undefined} onclick={() => (tab = id)}>{label}</button>
      {/each}
    </nav>
    <div class="tools">
      <select class="palette" aria-label="Theme" title="Theme" bind:value={settings.palette} onchange={saveSettings}>
        {#each PALETTES as t}<option value={t.id}>{t.label}</option>{/each}
      </select>
      <div class="seg modes" role="group" aria-label="Day or Night">
        {#each MODES as [m, icon, label]}
          <button class:on={settings.theme === m} aria-pressed={settings.theme === m} title={label} aria-label={label} onclick={() => setMode(m)}><Icon name={icon} size={16} /></button>
        {/each}
      </div>
    </div>
  </header>

  <main>
    {#if tab === 'projects'}<ProjectsView {goto} />
    {:else if tab === 'plan'}<PlanView {goto} />
    {:else if tab === 'view3d'}<View3D {goto} />
    {:else if tab === 'missions'}<MissionsView {goto} />
    {:else if tab === 'controller'}<ControllerView {goto} />
    {:else if tab === 'conditions'}<ConditionsView />
    {:else}<SettingsView />{/if}
  </main>

  <div class="toasts">
    {#if session.busy}<div class="toast float busy" role="status">{session.busy}</div>{/if}
    {#if session.error}<div class="toast float err" role="alert"><span>{session.error}</span><button class="x" aria-label="Close" onclick={() => (session.error = '')}><Icon name="x" size={15} /></button></div>{/if}
  </div>
</div>

<style>
  .app { position: relative; height: 100%; }
  main { position: absolute; top: var(--head-h); left: 0; right: 0; bottom: 0; overflow: hidden; }

  /* Top bar: solid, full width, the shell of every page. */
  .bar {
    position: absolute; z-index: 20; top: 0; left: 0; right: 0;
    height: var(--head-h); padding: var(--safe-top) 12px 0 8px;
    display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr) auto; align-items: stretch; gap: 16px;
    background: var(--panel); border-bottom: 1px solid var(--line);
  }
  .brand {
    min-width: 0; max-width: 340px; align-self: center;
    border: 0; background: transparent; padding: 4px 8px 4px 4px; gap: 9px; font-weight: 450;
  }
  .brand:hover:not(:disabled) { background: var(--hover); }
  .mark {
    width: 28px; height: 28px; border-radius: var(--r); flex: none;
    display: grid; place-items: center; background: var(--accent); color: var(--on-accent);
  }
  .brand b { font-size: 15px; font-weight: 680; letter-spacing: -0.01em; white-space: nowrap; }
  .slash { color: var(--line-strong); font-weight: 300; }
  .proj { color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }

  .tabs { display: flex; align-items: stretch; gap: 2px; overflow-x: auto; scrollbar-width: none; min-width: 0; }
  .tabs::-webkit-scrollbar { display: none; }
  .tab {
    position: relative; min-height: 0; border: 0; border-radius: 0; background: transparent;
    padding: 0 12px; white-space: nowrap; color: var(--ink-2); font-weight: 540;
  }
  .tab::after {
    content: ''; position: absolute; left: 10px; right: 10px; bottom: -1px; height: 2px; border-radius: 2px 2px 0 0;
    background: var(--accent); transform: scaleX(0); transition: transform 0.18s var(--ease);
  }
  .tab:hover:not(:disabled):not(.on) { background: transparent; color: var(--ink); }
  .tab.on, .tab.on:hover:not(:disabled) { background: transparent; border-color: transparent; color: var(--ink); font-weight: 640; }
  .tab.on::after { transform: scaleX(1); }

  .tools { display: flex; align-items: center; gap: 8px; }
  .palette { width: auto; min-width: 128px; font-weight: 540; }
  .modes button { flex: none; width: calc(var(--ctl-h) - 2px); padding: 0; }

  .toasts {
    position: absolute; z-index: 30; left: 50%; transform: translateX(-50%);
    bottom: calc(var(--safe-bottom) + 92px);
    display: grid; gap: 8px; justify-items: center; width: min(640px, calc(100% - 2 * var(--gap)));
    pointer-events: none;
  }
  .toast {
    pointer-events: auto; border-radius: var(--r-lg); padding: 9px 14px; font-size: var(--fs-md);
    display: flex; align-items: center; gap: 10px; animation: rise 0.2s var(--ease);
  }
  .busy::before { content: ''; width: 14px; height: 14px; border: 2px solid var(--accent); border-right-color: transparent; border-radius: 50%; animation: spin 0.8s linear infinite; flex: none; }
  .err { background: var(--bad-soft); border-color: color-mix(in oklab, var(--bad) 40%, var(--panel)); padding-right: 6px; }
  .err span { flex: 1; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }

  @media (max-width: 1240px) { .proj, .slash { display: none; } }
  @media (max-width: 1020px) {
    .brand b { display: none; }
    .palette { min-width: 0; }
    .bar { gap: 8px; }
  }
  @media (max-width: 640px) { .palette { display: none; } }
</style>
