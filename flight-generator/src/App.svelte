<script lang="ts">
  import { onMount } from 'svelte';
  import { db } from './lib/db.svelte.ts';
  import { onBack } from './lib/platform.ts';
  import { run, settings, ui, type View } from './lib/state.svelte.ts';
  import { applyTheme, themeById } from './lib/themes.ts';
  import Icon from './ui/Icon.svelte';
  import Passport from './ui/Passport.svelte';
  import PlanForm from './ui/PlanForm.svelte';
  import Results from './ui/Results.svelte';
  import Toast from './ui/Toast.svelte';
  import History from './ui/views/History.svelte';
  import Settings from './ui/views/Settings.svelte';

  let sysNight = $state(typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
  const night = $derived(settings.mode === 'night' || (settings.mode === 'auto' && sysNight));
  $effect(() => applyTheme(themeById(settings.theme), night));

  let width = $state(typeof window !== 'undefined' ? window.innerWidth : 1200);
  $effect(() => {
    ui.wide = width >= 900;
    if (ui.wide && ui.view === 'flights') ui.view = 'plan';
  });

  onMount(() => {
    db.load();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => (sysNight = mq.matches);
    mq.addEventListener('change', on);
    onBack(() => {
      if (ui.passport) return (ui.passport = null), true;
      if (run.selected >= 0 && (run.set?.flights.length || 0) > 1) return (run.selected = -1), true;
      if (ui.view !== 'plan') return (ui.view = 'plan'), true;
      return false;
    });
    return () => mq.removeEventListener('change', on);
  });

  const tabs: { id: View; name: string; icon: string }[] = [
    { id: 'plan', name: 'Plan', icon: 'plan' },
    { id: 'flights', name: 'Flights', icon: 'list' },
    { id: 'history', name: 'History', icon: 'history' },
    { id: 'settings', name: 'Settings', icon: 'settings' },
  ];
  const railTabs = tabs.filter((t) => t.id !== 'flights');
  const count = $derived(run.set?.flights.length || 0);
</script>

<svelte:window bind:innerWidth={width} />

<div class="app" class:wide={ui.wide}>
  {#if ui.wide}
    <aside class="rail">
      <div class="brand"><span class="mark"><Icon name="plane" size={20} /></span></div>
      {#each railTabs as t}
        <button class="rb" class:on={ui.view === t.id} onclick={() => (ui.view = t.id)} title={t.name}>
          <Icon name={t.icon} size={22} /><span>{t.name}</span>
        </button>
      {/each}
    </aside>
    <main class="main">
      {#if ui.view === 'plan'}
        <div class="split">
          <section class="formpane">
            <header class="ttl">
              <span class="label">Flight Generator</span>
              <h1 class="display">Plan flights</h1>
            </header>
            <div class="card">{#if db.idx}<PlanForm />{:else}<p class="section muted">{db.error || 'Loading airports…'}</p>{/if}</div>
          </section>
          <section class="respane"><Results /></section>
        </div>
      {:else if ui.view === 'history'}
        <div class="page"><History /></div>
      {:else}
        <div class="page"><Settings /></div>
      {/if}
    </main>
  {:else}
    <header class="top">
      <span class="mark"><Icon name="plane" size={18} /></span>
      <span class="display tt">{ui.view === 'plan' ? 'Plan flights' : ui.view === 'flights' ? 'Flights' : ui.view === 'history' ? 'History' : 'Settings'}</span>
    </header>
    <main class="phone">
      {#if ui.view === 'plan'}
        <div class="card">{#if db.idx}<PlanForm />{:else}<p class="section muted">{db.error || 'Loading airports…'}</p>{/if}</div>
      {:else if ui.view === 'flights'}
        <Results />
      {:else if ui.view === 'history'}
        <History />
      {:else}
        <Settings />
      {/if}
    </main>
    <nav class="tabs">
      {#each tabs as t}
        <button class:on={ui.view === t.id} onclick={() => (ui.view = t.id)}>
          <span class="ti"><Icon name={t.icon} size={22} />{#if t.id === 'flights' && count}<span class="cnt num">{count}</span>{/if}</span>
          <span>{t.name}</span>
        </button>
      {/each}
    </nav>
  {/if}
  {#if ui.passport}<Passport flight={ui.passport} />{/if}
  <Toast />
</div>

<style>
  .app { height: 100%; }
  .mark { display: inline-grid; place-items: center; width: 34px; height: 34px; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); }

  /* ---- wide (Windows / tablet landscape) ---- */
  .app.wide { display: grid; grid-template-columns: 84px 1fr; height: 100vh; }
  .rail { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 16px 0; border-right: 1px solid var(--line); background: var(--surface); }
  .brand { margin-bottom: 14px; }
  .brand .mark { width: 44px; height: 44px; }
  .rb { width: 68px; padding: 10px 0 8px; border: 0; background: transparent; border-radius: var(--radius); color: var(--muted); display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; letter-spacing: .04em; }
  .rb:hover { background: var(--surface2); color: var(--text); }
  .rb.on { color: var(--accent); background: var(--surface2); }
  .main { overflow: hidden; min-width: 0; }
  .split { display: grid; grid-template-columns: minmax(380px, 440px) 1fr; height: 100vh; }
  .formpane { overflow-y: auto; padding: 22px 18px 28px 22px; border-right: 1px solid var(--line); }
  .respane { overflow-y: auto; padding: 22px 26px 28px; }
  .ttl { margin: 0 4px 14px; }
  .ttl h1 { margin: 2px 0 0; font-size: 34px; line-height: 1; }
  .page { height: 100vh; overflow-y: auto; padding: 22px 28px 40px; }

  /* ---- phone ---- */
  .top { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 10px; padding: calc(10px + env(safe-area-inset-top)) 16px 10px; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(10px); border-bottom: 1px solid var(--line); }
  .tt { font-size: 22px; }
  .phone { padding: 14px 12px calc(96px + env(safe-area-inset-bottom)); }
  .tabs { position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; display: grid; grid-template-columns: repeat(4, 1fr); padding: 6px 6px calc(6px + env(safe-area-inset-bottom)); background: var(--surface); border-top: 1px solid var(--line); }
  .tabs button { border: 0; background: transparent; color: var(--muted); display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 0; font-size: 11.5px; font-weight: 700; border-radius: var(--radius); }
  .tabs button.on { color: var(--accent); }
  .ti { position: relative; display: inline-flex; }
  .cnt { position: absolute; top: -6px; right: -12px; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 9px; background: var(--accent); color: var(--on-accent); font-size: 10.5px; display: grid; place-items: center; }

  @media (min-width: 900px) and (max-width: 1180px) {
    .split { grid-template-columns: minmax(360px, 400px) 1fr; }
  }
</style>
