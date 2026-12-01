<script lang="ts">
  import { current } from '../lib/state.svelte';
  import { session, busy } from '../lib/session.svelte';
  import { buildPack, fmtDuration } from '../lib/engine';
  import { saveFilesToFolder } from '../lib/platform';
  import { missionColor } from '../lib/colors';

  let { goto }: { goto: (tab: string) => void } = $props();
  const p = $derived(current());
  const plan = $derived(p && session.planFor === p.id ? session.plan : null);
  const pack = $derived(plan && p ? buildPack(plan, p.subject?.name || p.title) : null);
  let saved = $state('');

  async function save() {
    if (!pack || !p) return;
    const folder = (p.subject?.name || p.title).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-');
    const where = await busy('Saving…', () => saveFilesToFolder(pack.files.map((f) => ({ name: f.name, data: f.data })), `${folder}_${p.date}`));
    if (where) saved = where;
  }
</script>

<div class="page">
  {#if !plan || !pack}
    <p>No plan yet. Plan the missions on the Plan page first.</p>
    <button onclick={() => goto('plan')}>Go to Plan</button>
  {:else}
    <h2>{p?.subject?.name} — {plan.missions.length} missions</h2>
    <p class="muted">Take-off {plan.takeoff.name ? `(${plan.takeoff.name}) ` : ''}· heights above take-off · height shift {plan.heightOffset >= 0 ? '+' : ''}{plan.heightOffset.toFixed(1)} m · return-home height {plan.options.rthHeight} m</p>
    <table>
      <thead><tr><th>Mission</th><th>File</th><th class="n">Points</th><th class="n">Photos</th><th class="n">Heights</th><th class="n">Time</th><th>Check</th></tr></thead>
      <tbody>
        {#each pack.reports as r}
          <tr>
            <td><span class="dot" style:background={missionColor(r.id)}></span> <b>{r.id}</b> {r.name}</td>
            <td><code>{r.file}</code></td>
            <td class="n">{r.waypoints}</td><td class="n">{r.photos || 'video'}</td>
            <td class="n">{r.hMin === r.hMax ? r.hMin : `${r.hMin}–${r.hMax}`} m</td>
            <td class="n">{fmtDuration(r.timing.duration)}</td>
            <td>{#if r.problems.length}<span class="bad">{r.problems.join('; ')}</span>{:else}<span class="good">OK</span>{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <h3>Camera settings to set in DJI Fly</h3>
    <p class="muted small">Mission files cannot store camera settings — set these before pressing start.</p>
    {#each plan.missions as m}<div class="cam"><b>{m.id}</b> {m.cameraNote}</div>{/each}
    {#if plan.warnings.length}
      <h3>Checks</h3>
      {#each plan.warnings as w}<div class="warn {w.level}">{w.message}{#if w.fix}<div class="small">{w.fix}</div>{/if}</div>{/each}
    {/if}
    <div class="row">
      <button class="primary" onclick={save}>Save mission pack to a folder</button>
      <button onclick={() => goto('controller')}>Load onto the controller</button>
    </div>
    {#if saved}<p class="good">Saved to {saved}. It holds the KMZ files, the Google Earth file and a GPX for CoMaps.</p>{/if}
  {/if}
</div>

<style>
  .page { padding: 18px 22px; overflow-y: auto; height: 100%; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; margin: 10px 0; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  .n { text-align: right; white-space: nowrap; }
  .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .cam { font-size: 14px; margin: 4px 0; }
</style>
