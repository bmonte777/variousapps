<script lang="ts">
  import { onMount } from 'svelte';
  import { data } from './lib/data.svelte';
  import { onReminderTap, scheduleReminders, startDesktopReminders } from './lib/notify';
  import { player } from './lib/player.svelte';
  import { isAndroid } from './lib/platform';
  import { settings } from './lib/settings.svelte';
  import { loadCachedRoster, refreshRoster, shift } from './lib/shiftclock.svelte';
  import { parseRoster } from './lib/roster';
  import { buildProgrammeDays } from './lib/programme';
  import { patchSettings } from './lib/settings.svelte';
  import { unlockAudio } from './lib/speech';
  import { startSync } from './lib/sync.svelte';
  import { ui } from './lib/ui.svelte';
  import { buildSession, openDraft, startPlanned } from './lib/start';
  import Nav from './ui/Nav.svelte';
  import Player from './ui/Player.svelte';
  import Body from './ui/views/Body.svelte';
  import Equipment from './ui/views/Equipment.svelte';
  import ExerciseDetail from './ui/views/ExerciseDetail.svelte';
  import ExerciseEdit from './ui/views/ExerciseEdit.svelte';
  import Library from './ui/views/Library.svelte';
  import More from './ui/views/More.svelte';
  import Plan from './ui/views/Plan.svelte';
  import Preview from './ui/views/Preview.svelte';
  import ProgrammeNew from './ui/views/ProgrammeNew.svelte';
  import ProgrammeView from './ui/views/ProgrammeView.svelte';
  import Progress from './ui/views/Progress.svelte';
  import SessionDetail from './ui/views/SessionDetail.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Today from './ui/views/Today.svelte';
  import Train from './ui/views/Train.svelte';

  $effect(() => {
    void settings.theme;
    void settings.mode;
    void ui.systemDark;
    ui.apply();
  });

  // reminders follow the plan (Android schedules them with the system)
  $effect(() => {
    const plans = $state.snapshot(data.plans);
    void settings.remind;
    void settings.remindLead;
    if (data.loaded) scheduleReminders(plans as typeof data.plans);
  });

  // hook for automated screenshots and tests (local only)
  (window as unknown as { kettle: unknown }).kettle = {
    data,
    ui,
    player,
    settings,
    shift,
    parseRoster,
    buildSession,
    openDraft,
    patchSettings,
    buildProgrammeDays,
  };

  onMount(() => {
    (async () => {
      await data.load();
      await loadCachedRoster();
      refreshRoster();
      await startSync(() => refreshRoster());
      startDesktopReminders(() => data.plans);
      onReminderTap((planId) => {
        const p = data.get<import('./lib/models').PlanEntry>(planId);
        if (p && p.what === 'session') startPlanned(p);
        else ui.go('plan');
      });
    })();
    setInterval(() => refreshRoster(), 6 * 3600000);
    if (isAndroid) {
      import('@capacitor/app').then(({ App }) => {
        App.addListener('backButton', () => {
          if (ui.playing) return;
          if (!ui.back()) App.minimizeApp();
        });
      });
    }
    const unlock = () => {
      unlockAudio();
      window.removeEventListener('pointerdown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
  });

  const firstRun = $derived(data.loaded && !data.equipment.setupDone);
</script>

<div class="app" class:narrow={!ui.wide}>
  {#if !data.loaded}
    <div class="content"><div class="page"><p class="muted">Loading…</p></div></div>
  {:else if firstRun}
    <div class="content"><Equipment firstRun={true} /></div>
  {:else}
    {#if ui.wide}<Nav />{/if}
    <main class="content">
      {#key ui.route.view + (ui.route.id || '')}
        {#if ui.route.view === 'today'}<Today />
        {:else if ui.route.view === 'plan'}<Plan />
        {:else if ui.route.view === 'train'}<Train />
        {:else if ui.route.view === 'preview'}<Preview />
        {:else if ui.route.view === 'library'}<Library />
        {:else if ui.route.view === 'exercise'}<ExerciseDetail id={ui.route.id || ''} />
        {:else if ui.route.view === 'exercise-edit'}<ExerciseEdit id={ui.route.id || ''} />
        {:else if ui.route.view === 'progress'}<Progress />
        {:else if ui.route.view === 'session'}<SessionDetail id={ui.route.id || ''} />
        {:else if ui.route.view === 'body'}<Body />
        {:else if ui.route.view === 'equipment'}<Equipment />
        {:else if ui.route.view === 'settings'}<Settings />
        {:else if ui.route.view === 'programme-new'}<ProgrammeNew />
        {:else if ui.route.view === 'programme'}<ProgrammeView id={ui.route.id || ''} />
        {:else if ui.route.view === 'more'}<More />
        {/if}
      {/key}
    </main>
    {#if !ui.wide}<Nav />{/if}
  {/if}
</div>

{#if player.phase !== 'off'}<Player />{/if}

{#if ui.toast}
  <div class="toast" class:error={ui.toast.kind === 'error'} class:top={ui.playing} role="status">{ui.toast.text}</div>
{/if}
