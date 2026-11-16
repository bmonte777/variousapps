<script lang="ts">
  // The Workouts module: Kettle's screens inside Recomp Hub.
  import { data } from './lib/data.svelte';
  import { syncState } from './lib/sync.svelte';
  import { settings } from './lib/settings.svelte';
  import { L } from '../../lib/tr.svelte';
  import { ui } from './lib/ui.svelte';
  import Body from './ui/views/Body.svelte';
  import Equipment from './ui/views/Equipment.svelte';
  import ExerciseDetail from './ui/views/ExerciseDetail.svelte';
  import ExerciseEdit from './ui/views/ExerciseEdit.svelte';
  import Library from './ui/views/Library.svelte';
  import Plan from './ui/views/Plan.svelte';
  import Preview from './ui/views/Preview.svelte';
  import ProgrammeNew from './ui/views/ProgrammeNew.svelte';
  import ProgrammeView from './ui/views/ProgrammeView.svelte';
  import Progress from './ui/views/Progress.svelte';
  import SessionDetail from './ui/views/SessionDetail.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Today from './ui/views/Today.svelte';
  import Train from './ui/views/Train.svelte';

  // A fresh install that is connected waits for the first pull before asking for the equipment,
  // so a quick first-run answer can never replace the equipment already in the Kettle Gist.
  const waiting = $derived(data.loaded && !data.equipment.setupDone && !!settings.gistId && !syncState.lastSync && syncState.status !== 'error' && syncState.status !== 'off');
  const firstRun = $derived(data.loaded && !data.equipment.setupDone && !waiting);
</script>

<div style="--mod:var(--m-workouts);display:contents">
  {#if !data.loaded || waiting}
    <div class="page"><p class="muted">{waiting ? L('Getting your Kettle data from GitHub…') : L('Loading…')}</p></div>
  {:else if firstRun}
    <Equipment firstRun={true} />
  {:else}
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
      {:else if ui.route.view === 'more'}<Today />
      {/if}
    {/key}
  {/if}
</div>
