<script lang="ts">
  import { onMount } from 'svelte';
  import { alarmState, rescheduleSoon, reschedule, startDesktopLoop } from './lib/alarms.svelte';
  import { store } from './lib/data.svelte';
  import { demoActive, startDemo } from './lib/demo';
  import { isAndroid } from './lib/platform';
  import { local, onSyncedChanged } from './lib/settings.svelte';
  import { canSync, syncNow, syncSoon } from './lib/sync.svelte';
  import { ui } from './lib/ui.svelte';
  import AlarmOverlay from './ui/AlarmOverlay.svelte';
  import DayEditor from './ui/DayEditor.svelte';
  import Nav from './ui/Nav.svelte';
  import Month from './ui/views/Month.svelte';
  import Roster from './ui/views/Roster.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Today from './ui/views/Today.svelte';
  import Week from './ui/views/Week.svelte';

  const demo = demoActive();
  if (demo) startDemo();

  $effect(() => {
    ui.apply();
  });

  onMount(() => {
    if (demo) return;
    store.onChange(() => {
      syncSoon();
      rescheduleSoon();
    });
    onSyncedChanged(() => {
      syncSoon();
      rescheduleSoon();
    });
    void reschedule();
    startDesktopLoop();
    if (canSync() && local.syncAuto) void syncNow().then(() => reschedule());

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      ui.now = Date.now();
      if (canSync() && local.syncAuto) void syncNow().then(() => reschedule());
      else void reschedule();
    };
    document.addEventListener('visibilitychange', onVisible);

    let removeBack: (() => void) | null = null;
    if (isAndroid) {
      import('@capacitor/app').then(({ App }) => {
        App.addListener('backButton', () => {
          if (alarmState.ringing) alarmState.ringing = null;
          else if (ui.editDate) ui.editDate = null;
          else if (ui.view !== 'today') ui.go('today');
          else App.minimizeApp();
        }).then((h) => (removeBack = () => h.remove()));
      });
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      removeBack?.();
    };
  });
</script>

<div class="shell" class:wide={ui.wide}>
  <Nav />
  <main class="scroll">
    {#if ui.view === 'today'}<Today />
    {:else if ui.view === 'week'}<Week />
    {:else if ui.view === 'month'}<Month />
    {:else if ui.view === 'roster'}<Roster />
    {:else}<Settings />{/if}
  </main>
</div>

{#if ui.editDate}<DayEditor date={ui.editDate} />{/if}
<AlarmOverlay />

{#if ui.toast}
  <div class="toast {ui.toast.kind}" role="status">{ui.toast.text}</div>
{/if}

<style>
  .shell {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding-top: env(safe-area-inset-top);
  }
  .shell.wide {
    flex-direction: row;
  }
  main {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    background: var(--bg);
  }
  .toast {
    position: fixed;
    left: 50%;
    bottom: calc(84px + env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 60;
    background: var(--text);
    color: var(--bg);
    padding: 12px 18px;
    border-radius: var(--radius);
    max-width: min(92vw, 520px);
    font-size: 14px;
    font-weight: 600;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
  }
  .toast.error {
    background: var(--danger);
    color: #fff;
  }
  .wide ~ .toast,
  :global(.shell.wide) ~ .toast {
    bottom: 24px;
  }
</style>
