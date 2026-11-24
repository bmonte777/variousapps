<script lang="ts">
  // The finished recording, before it is saved: the whole route, the numbers and the splits; a name,
  // the walk type, and whether it goes into the daily log. If the app was closed here, the recording
  // waits on the phone and this screen comes back.
  import { L } from '../../../lib/tr.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import * as lg from '../../recomp/lib/log';
  import { logKm, logMinutes } from '../lib/activity';
  import { lines } from '../lib/geo';
  import { numText, session } from '../lib/session.svelte';
  import { locale } from '../../recomp/lib/text';
  import { ui } from '../lib/ui.svelte';
  import MapView from './MapView.svelte';
  import StatsGrid from './StatsGrid.svelte';
  import SplitsTable from './SplitsTable.svelte';

  const d = $derived(session.draft!);
  // svelte-ignore state_referenced_locally
  let name = $state(session.draft?.act.name ?? '');
  let walkType = $state(lg.WALK_TYPES[0]);
  let toLog = $state(true);
  let confirmDiscard = $state(false);
  const routeLines = $derived(lines(d.track));
  const tooShort = $derived(d.act.stats.active < 60);
  const empty = $derived(d.track.length < 2);

  async function save() {
    const id = await session.save({ name, walkType, toLog: toLog && !tooShort });
    if (id) ui.open(id);
  }
  function discard() {
    if (!confirmDiscard) {
      confirmDiscard = true;
      setTimeout(() => (confirmDiscard = false), 3500);
      return;
    }
    void session.discard();
  }
</script>

<section class="card ink done">
  <span class="label">{L('Finished')}</span>
  <h2 class="display">{d.act.type === 'ride' ? L('Nice ride!') : L('Nice walk!')}</h2>
</section>

{#if empty}
  <section class="card"><p class="small">{L('No route was recorded — the GPS never got a fix. You can still save the time, or discard it.')}</p></section>
{:else}
  <MapView lines={routeLines} fit={1} height="38vh" />
{/if}

<StatsGrid act={d.act} />

<section class="card">
  <label class="field"><span>{L('Name')}</span><input type="text" bind:value={name} maxlength="80" /></label>
  {#if d.act.type === 'walk'}
    <label class="field"><span>{L('Walk type in the daily log')}</span>
      <select bind:value={walkType}>{#each lg.WALK_TYPES as t (t)}<option value={t}>{L(t)}</option>{/each}</select>
    </label>
  {/if}
  <label class="toggle">
    <input type="checkbox" bind:checked={toLog} disabled={tooShort} />
    <span class="grow">
      <b>{L('Add to the daily log')}</b>
      <span class="small muted">
        {#if tooShort}{L('Too short for the daily log (it needs at least a minute).')}
        {:else if d.act.type === 'walk'}{L('{0} · {1} min · {2} km on {3}', L(walkType), logMinutes(d.act), numText(logKm(d.act), 2), new Date(d.act.startedAt).toLocaleDateString(locale()))}
        {:else}{L('Workout “Other workout” · {0} min, with a note of the distance', logMinutes(d.act))}{/if}
      </span>
    </span>
  </label>
  <div class="row">
    <button class="btn big primary grow" onclick={save} disabled={session.busy}><Icon name="check" /> {L('Save')}</button>
    <button class="btn big danger" onclick={discard}>{confirmDiscard ? L('Tap again to discard') : L('Discard')}</button>
  </div>
</section>

{#if d.act.splits.length > 1}<SplitsTable act={d.act} />{/if}
