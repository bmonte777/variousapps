<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from './lib/i18n.svelte';
  import { isAndroid, isTauri } from './lib/platform';
  import { settings } from './lib/settings.svelte';
  import { sky } from './lib/sky.svelte';
  import { checkStandalone, onStandaloneChange, standalone } from './lib/standalone.svelte';
  import { gistState } from './lib/synccheck.svelte';
  import { L } from './lib/tr.svelte';
  import { ui } from './lib/ui.svelte';
  import Nav from './ui/Nav.svelte';
  import ModuleView from './ui/views/ModuleView.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Today from './ui/views/Today.svelte';
  // Shifts (ShiftClock) and Workouts (Kettle)
  import Shifts from './modules/shiftclock/Shifts.svelte';
  import { bootShifts, shiftsVisible } from './modules/shiftclock/boot';
  import { alarmState, reschedule } from './modules/shiftclock/lib/alarms.svelte';
  import { ui as sc } from './modules/shiftclock/lib/ui.svelte';
  import AlarmOverlay from './modules/shiftclock/ui/AlarmOverlay.svelte';
  import Workouts from './modules/kettle/Workouts.svelte';
  import { bootWorkouts, rescheduleWorkoutReminders } from './modules/kettle/boot.svelte';
  import { player } from './modules/kettle/lib/player.svelte';
  import { data as ktData } from './modules/kettle/lib/data.svelte';
  import { demoActive, startDemo } from './modules/shiftclock/lib/demo';
  import { nowMs } from './modules/shiftclock/lib/time';
  import { patchSettings } from './lib/settings.svelte';
  import { ui as kt } from './modules/kettle/lib/ui.svelte';
  import Player from './modules/kettle/ui/Player.svelte';
  // Recomp (LucidField's daily log + Shift Recomp Plan v7)
  import Recomp from './modules/recomp/Recomp.svelte';
  import { ui as rc } from './modules/recomp/lib/ui.svelte';
  import { recomp } from './modules/recomp/lib/store.svelte';
  import { startRecompSync } from './modules/recomp/lib/sync.svelte';
  // Tea (Steep: 94 teas, photos, the brewing timer; on the device only)
  import Tea from './modules/tea/Tea.svelte';
  import { ui as tt } from './modules/tea/lib/ui.svelte';
  import { brew, resumeBrew } from './modules/tea/lib/brew.svelte';
  import { tea } from './modules/tea/lib/store.svelte';
  // Meals (the recipe library: TheMealDB recipes made to fit the food rules + Plan v7; on the device only)
  import Meals from './modules/meals/Meals.svelte';
  import { ui as ml } from './modules/meals/lib/ui.svelte';
  import { meals } from './modules/meals/lib/store.svelte';

  // demo mode for screenshots (local only): ?demo=1&now=2026-11-16T15:10&lang=pt&mod=shifts&view=week
  const demo = demoActive();
  if (demo) {
    startDemo();
    const q = new URLSearchParams(location.search);
    if (q.get('lang')) patchSettings({ lang: q.get('lang') as 'en' | 'pt' });
    if (q.get('hubtheme')) patchSettings({ theme: q.get('hubtheme')! });
    if (q.get('mod')) ui.go(q.get('mod') as 'shifts');
    if (q.get('tea')) tt.open(q.get('tea')!);
    else if (q.get('teaview')) tt.go(q.get('teaview') as 'timer');
    if (q.get('recipe')) ml.open(q.get('recipe')!);
    else if (q.get('mealview')) ml.go(q.get('mealview') as 'plan');
    sky.now = nowMs();
    void import('./modules/kettle/lib/data.svelte').then(({ data }) => data.load());
  }

  $effect(() => {
    void settings.theme;
    void settings.mode;
    void ui.systemDark;
    ui.apply();
  });
  $effect(() => {
    void sky.info;
    sky.apply(ui.night);
  });
  $effect(() => {
    document.documentElement.lang = settings.lang === 'pt' ? 'pt-PT' : 'en';
    document.title = t('app.name');
  });
  // Windows tray menu in the chosen language
  $effect(() => {
    const open = L('Open Recomp Hub');
    const quit = L('Quit Recomp Hub');
    if (isTauri) import('@tauri-apps/api/core').then(({ invoke }) => invoke('set_tray_labels', { open, quit }).catch(() => {}));
  });
  // alarm and reminder texts follow the language
  $effect(() => {
    void settings.lang;
    if (!standalone.checked) return;
    void reschedule();
    rescheduleWorkoutReminders();
  });

  // hook for automated screenshots and tests (local only)
  (window as unknown as { recompHub: unknown }).recompHub = { ui, settings, gistState, sc, kt, rc, recomp, tt, tea, brew, ml, meals, sky, player, ktData, startKt: () => import('./modules/kettle/lib/start') };

  onMount(() => {
    if (demo) return;
    (async () => {
      // who rings: decided before anything is scheduled, so nothing rings twice
      await checkStandalone();
      onStandaloneChange(() => {
        void reschedule();
        rescheduleWorkoutReminders();
      });
      bootShifts();
      startRecompSync();
      resumeBrew();
      await bootWorkouts();
    })();

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      sky.now = nowMs();
      void checkStandalone().then(() => shiftsVisible());
    };
    document.addEventListener('visibilitychange', onVisible);

    if (isAndroid) {
      import('@capacitor/app').then(({ App }) => {
        App.addListener('backButton', () => {
          if (alarmState.ringing) {
            alarmState.ringing = null;
            return;
          }
          if (ui.route.view === 'workouts') {
            if (kt.playing) return;
            if (kt.back()) return;
          }
          if (ui.route.view === 'shifts' && sc.back()) return;
          if (ui.route.view === 'recomp' && rc.back()) return;
          if (ui.route.view === 'tea' && tt.back()) return;
          if (ui.route.view === 'meals' && ml.back()) return;
          if (!ui.back()) App.minimizeApp();
        });
      });
    }
    return () => document.removeEventListener('visibilitychange', onVisible);
  });
</script>

<div class="app" class:narrow={!ui.wide}>
  {#if ui.wide}<Nav />{/if}
  <main class="content">
    <div class="sky" aria-hidden="true"></div>
    {#key ui.route.view}
      {#if ui.route.view === 'today'}<Today />
      {:else if ui.route.view === 'settings'}<Settings />
      {:else if ui.route.view === 'shifts'}<Shifts />
      {:else if ui.route.view === 'workouts'}<Workouts />
      {:else if ui.route.view === 'recomp'}<Recomp />
      {:else if ui.route.view === 'tea'}<Tea />
      {:else if ui.route.view === 'meals'}<Meals />
      {:else}<ModuleView id={ui.route.view} />
      {/if}
    {/key}
  </main>
  {#if !ui.wide}<Nav />{/if}
</div>

{#if player.phase !== 'off'}<Player />{/if}
<div class="sc"><AlarmOverlay /></div>

{#if ui.toast}
  <div class="toast" class:error={ui.toast.kind === 'error'} class:top={kt.playing} role="status">{ui.toast.text}</div>
{/if}
