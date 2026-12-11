<script lang="ts">
  import ProjectsView from './ui/ProjectsView.svelte';
  import PlanView from './ui/PlanView.svelte';
  import MissionsView from './ui/MissionsView.svelte';
  import ControllerView from './ui/ControllerView.svelte';
  import ConditionsView from './ui/ConditionsView.svelte';
  import SettingsView from './ui/SettingsView.svelte';
  import View3D from './ui/View3D.svelte';
  import Icon from './ui/Icon.svelte';
  import { settings, saveSettings, current, store, visibleProjects, mergeIncoming, type Project } from './lib/state.svelte';
  import { takeInbox, bridgeOn } from './lib/bridge';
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

  // Plans made in Claude (MyMavic4 for Claude) arrive through the inbox.
  let fromClaude = $state('');
  let claudeTimer: ReturnType<typeof setTimeout> | undefined;
  async function checkInbox() {
    const got = await takeInbox<Project>().catch(() => []);
    if (!got.length) return;
    for (const p of got) if (session.planFor === p.id) { session.plan = null; session.coverage = null; }
    const titles = mergeIncoming(got);
    if (!titles.length) return;
    if (!store.currentId) store.currentId = got[got.length - 1].id;
    fromClaude = titles.length === 1 ? `Planned in Claude: ${titles[0]} — open it in Projects.` : `Planned in Claude: ${titles.join(', ')}.`;
    clearTimeout(claudeTimer);
    claudeTimer = setTimeout(() => (fromClaude = ''), 9000);
  }
  $effect(() => {
    if (!bridgeOn) return;
    checkInbox();
    const t = setInterval(checkInbox, 5000);
    const f = () => checkInbox();
    window.addEventListener('focus', f);
    return () => { clearInterval(t); window.removeEventListener('focus', f); };
  });
  function toggleTheme() { settings.theme = settings.theme === 'day' ? 'night' : 'day'; saveSettings(); }
</script>

<div class="app" class:onmap={tab === 'plan' || tab === 'view3d'}>
  <main>
    {#if tab === 'projects'}<ProjectsView {goto} />
    {:else if tab === 'plan'}<PlanView {goto} />
    {:else if tab === 'view3d'}<View3D {goto} />
    {:else if tab === 'missions'}<MissionsView {goto} />
    {:else if tab === 'controller'}<ControllerView {goto} />
    {:else if tab === 'conditions'}<ConditionsView />
    {:else}<SettingsView />{/if}
  </main>

  <header>
    <button class="crumb glass" onclick={() => (tab = 'projects')} title="Projects">
      <span class="mark"></span><b>MyMavic4</b>
      {#if current()?.title}<span class="proj">/ {current()?.title}</span>{/if}
    </button>
    <nav class="tabs glass" aria-label="Pages">
      {#each TABS.filter(([id]) => !(isAndroid && id === 'controller')) as [id, label]}
        <button class="tab" class:on={tab === id} aria-current={tab === id ? 'page' : undefined} onclick={() => (tab = id)}>{label}</button>
      {/each}
    </nav>
    <button class="mode glass" onclick={toggleTheme} aria-label={settings.theme === 'day' ? 'Switch to Night' : 'Switch to Day'}>
      <Icon name={settings.theme === 'day' ? 'moon' : 'sun'} size={17} />{settings.theme === 'day' ? 'Night' : 'Day'}
    </button>
  </header>

  <div class="toasts">
    {#if session.busy}<div class="toast glass busy" role="status">{session.busy}</div>{/if}
    {#if fromClaude}<button class="toast glass claude" onclick={() => { tab = 'projects'; fromClaude = ''; }}>{fromClaude}</button>{/if}
    {#if session.error}<div class="toast glass err" role="alert"><span>{session.error}</span><button class="x" aria-label="Close" onclick={() => (session.error = '')}><Icon name="x" size={15} /></button></div>{/if}
  </div>
</div>

<style>
  .app { position: relative; height: 100%; }
  main { position: absolute; inset: 0; overflow: hidden; }

  header {
    position: absolute; z-index: 20;
    top: calc(var(--safe-top) + var(--gap)); left: var(--gap); right: var(--gap);
    height: var(--bar-h);
    display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 10px;
    pointer-events: none;
  }
  header > * { pointer-events: auto; }
  .crumb {
    justify-self: start; max-width: 100%; min-width: 0;
    display: flex; align-items: center; gap: 8px; height: var(--bar-h);
    padding: 0 18px 0 14px; color: var(--ink); font-weight: 400;
  }
  .crumb b { font-weight: 600; letter-spacing: 0.01em; }
  .mark { width: 11px; height: 11px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 3px var(--chip); flex: none; }
  .proj { color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .tabs {
    display: flex; gap: 2px; padding: 4px; border-radius: 999px; height: var(--bar-h);
    overflow-x: auto; scrollbar-width: none; max-width: calc(100vw - 2 * var(--gap));
  }
  .tab { border: 0; background: transparent; padding: 0 15px; white-space: nowrap; color: var(--ink); }
  .tab:hover:not(.on) { background: var(--chip); }
  .tab.on { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .mode { justify-self: end; display: flex; align-items: center; gap: 7px; height: var(--bar-h); padding: 0 16px; color: var(--ink); }

  .toasts {
    position: absolute; z-index: 30; left: 50%; transform: translateX(-50%);
    bottom: calc(var(--safe-bottom) + 84px);
    display: grid; gap: 8px; justify-items: center; width: min(640px, calc(100% - 2 * var(--gap)));
    pointer-events: none;
  }
  .toast { pointer-events: auto; border-radius: 999px; padding: 9px 18px; font-size: 14.5px; display: flex; align-items: center; gap: 10px; }
  .busy::before { content: ''; width: 13px; height: 13px; border: 2px solid var(--accent); border-right-color: transparent; border-radius: 50%; animation: spin 0.8s linear infinite; flex: none; }
  .claude { border-color: var(--accent); font-weight: 500; }
  .err { border-color: var(--bad); border-radius: 18px; padding-right: 8px; }
  .err span { flex: 1; }
  @keyframes spin { to { transform: rotate(360deg); } }

  @media (max-width: 1180px) { .proj { display: none; } .crumb { padding-right: 14px; } }
  @media (max-width: 980px) {
    header { grid-template-columns: auto 1fr auto; }
    .crumb b { display: none; }
    .mode { padding: 0 13px; font-size: 0; gap: 0; }
    .tabs { justify-self: center; max-width: 100%; }
  }
</style>
