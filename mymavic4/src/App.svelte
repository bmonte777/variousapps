<script lang="ts">
  import ProjectsView from './ui/ProjectsView.svelte';
  import PlanView from './ui/PlanView.svelte';
  import MissionsView from './ui/MissionsView.svelte';
  import ControllerView from './ui/ControllerView.svelte';
  import ConditionsView from './ui/ConditionsView.svelte';
  import SettingsView from './ui/SettingsView.svelte';
  import View3D from './ui/View3D.svelte';
  import { settings, saveSettings, current, store, visibleProjects } from './lib/state.svelte';
  import { session } from './lib/session.svelte';
  import { isAndroid } from './lib/platform';

  const TABS = [
    ['projects', 'Projects'], ['plan', 'Plan'], ['view3d', '3D view'], ['missions', 'Missions'], ['controller', 'Controller'], ['conditions', 'Light & weather'], ['settings', 'Settings'],
  ] as const;
  type Tab = (typeof TABS)[number][0];
  let tab = $state<Tab>(store.currentId ? 'plan' : 'projects');
  const goto = (t: string) => (tab = t as Tab);

  if (!store.currentId && visibleProjects()[0]) store.currentId = visibleProjects()[0].id;

  $effect(() => { document.documentElement.dataset.theme = settings.theme; });
  function toggleTheme() { settings.theme = settings.theme === 'day' ? 'night' : 'day'; saveSettings(); }
</script>

<div class="app">
  <header>
    <b class="brand">MyMavic4</b>
    <nav>
      {#each TABS.filter(([id]) => !(isAndroid && id === 'controller')) as [id, label]}
        <button class="tab" class:on={tab === id} onclick={() => (tab = id)}>{label}</button>
      {/each}
    </nav>
    <span class="grow muted small proj">{current()?.title ?? ''}</span>
    <button onclick={toggleTheme}>{settings.theme === 'day' ? 'Night' : 'Day'}</button>
  </header>
  {#if session.busy}<div class="busybar">{session.busy}</div>{/if}
  {#if session.error}<div class="error" role="alert">{session.error} <button onclick={() => (session.error = '')}>✕</button></div>{/if}
  <main>
    {#if tab === 'projects'}<ProjectsView {goto} />
    {:else if tab === 'plan'}<PlanView {goto} />
    {:else if tab === 'view3d'}<View3D {goto} />
    {:else if tab === 'missions'}<MissionsView {goto} />
    {:else if tab === 'controller'}<ControllerView {goto} />
    {:else if tab === 'conditions'}<ConditionsView />
    {:else}<SettingsView />{/if}
  </main>
</div>
