<script lang="ts">
  import { onMount } from 'svelte';
  import mark from './assets/mark-inline.svg?raw';
  import { app, sync, startAutoSync, setTheme, pendingCount } from './lib/store.svelte.ts';
  import { nav, go, open, close } from './lib/nav.svelte.ts';
  import Icon from './ui/Icon.svelte';
  import Connect from './ui/Connect.svelte';
  import Today from './ui/Today.svelte';
  import CalendarView from './ui/CalendarView.svelte';
  import Bookings from './ui/Bookings.svelte';
  import Settings from './ui/Settings.svelte';
  import BookingView from './ui/BookingView.svelte';
  import NewBooking from './ui/NewBooking.svelte';
  import DaySheet from './ui/DaySheet.svelte';
  import BlockSheet from './ui/BlockSheet.svelte';

  onMount(() => {
    setTheme(app.theme);
    startAutoSync();
    if (app.conn) void sync();
  });

  const ago = $derived.by(() => {
    if (!app.lastSync) return 'Not synced';
    const m = Math.round((Date.now() - new Date(app.lastSync).getTime()) / 60000);
    return m < 1 ? 'Synced now' : m < 60 ? `Synced ${m} min ago` : `Synced ${Math.round(m / 60)} h ago`;
  });
  let tick = $state(0);
  onMount(() => {
    const t = setInterval(() => tick++, 30000);
    return () => clearInterval(t);
  });
  const status = $derived.by(() => {
    void tick;
    if (app.syncing) return { cls: 'is-spin', text: 'Syncing' };
    if (app.error) return { cls: 'is-err', text: 'Sync problem' };
    if (!app.online) return { cls: 'is-off', text: pendingCount() ? `Offline · ${pendingCount()} waiting` : 'Offline' };
    if (pendingCount()) return { cls: 'is-warn', text: `${pendingCount()} waiting` };
    return { cls: '', text: ago };
  });
  const tabs = [
    { v: 'today', label: 'Today', icon: 'home' },
    { v: 'calendar', label: 'Calendar', icon: 'calendar' },
    { v: 'new', label: 'New', icon: 'plus' },
    { v: 'bookings', label: 'Bookings', icon: 'list' },
    { v: 'settings', label: 'Settings', icon: 'settings' },
  ] as const;
</script>

{#if !app.conn}
  <div class="main"><Connect /></div>
{:else}
  <div class="app">
    <header class="top">
      <div class="top__brand">
        {@html mark}
        <div><b>Sextant<span>Tours</span> Desk</b><small>{app.conn.name}</small></div>
      </div>
      <div class="top__right">
        <button class="pill {status.cls}" onclick={() => sync()} title={app.error || 'Sync now'}>
          {#if app.syncing}<Icon name="sync" />{:else}<span class="dot"></span>{/if}
          <span>{status.text}</span>
        </button>
        <button class="st-mode" aria-label="Switch day or night mode" onclick={() => setTheme(app.theme === 'day' ? 'night' : 'day')}>
          <span class="st-mode__day"><Icon name="sun" /></span><span class="st-mode__night"><Icon name="moon" /></span>
        </button>
      </div>
    </header>

    <main class="main">
      {#if nav.view === 'today'}<Today />{:else if nav.view === 'calendar'}<CalendarView />{:else if nav.view === 'bookings'}<Bookings />{:else}<Settings />{/if}
    </main>

    <nav class="tabs" aria-label="Sections">
      {#each tabs as t}
        {#if t.v === 'new'}
          <div class="tab tab--new"><button class="fab" aria-label="New booking" onclick={() => open({ kind: 'new' })}><Icon name="plus" /></button></div>
        {:else}
          <button class="tab" class:is-active={nav.view === t.v} onclick={() => go(t.v)}>
            <span class="tab__ico"><Icon name={t.icon} /></span>{t.label}
          </button>
        {/if}
      {/each}
    </nav>
  </div>

  {#key JSON.stringify(nav.sheet)}
  {#if nav.sheet?.kind === 'booking'}
    <BookingView id={nav.sheet.id} />
  {:else if nav.sheet?.kind === 'new'}
    <NewBooking date={nav.sheet.date} />
  {:else if nav.sheet?.kind === 'day'}
    <DaySheet date={nav.sheet.date} />
  {:else if nav.sheet?.kind === 'block'}
    <BlockSheet date={nav.sheet.date} />
  {/if}
  {/key}
{/if}

{#if app.toast}<div class="toast" role="status">{app.toast}</div>{/if}
