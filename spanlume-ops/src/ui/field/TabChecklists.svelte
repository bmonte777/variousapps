<script lang="ts">
  import { checklistsFor, type ChecklistDef } from '../../lib/checklists';
  import { t } from '../../lib/i18n';
  import type { ChecklistRun, Job } from '../../lib/models';
  import { fmtTime } from '../../lib/models';
  import { byJob, data } from '../../lib/store.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';
  import { startRun } from './runs';

  let { job }: { job: Job } = $props();
  const defs = $derived(checklistsFor(job));
  const flightsCount = $derived(byJob(data.flights, job.id).length);

  const WHEN: Record<string, string> = { booking: 'At booking', survey: 'Site survey', flight: 'Every flight', end: 'End of day' };

  function runsOf(d: ChecklistDef): ChecklistRun[] {
    return byJob(data.runs, job.id)
      .filter((r) => r.template === d.id)
      .sort((a, b) => b.startedAt - a.startedAt);
  }
  function stats(d: ChecklistDef, r?: ChecklistRun) {
    if (!r) return { done: 0, no: 0 };
    return { done: d.items.filter((it) => r.answers[it.id]).length, no: d.items.filter((it) => r.answers[it.id]?.a === 'no').length };
  }
  async function open(d: ChecklistDef) {
    // flight checklists belong to the next flight; the post-flight list to the one just flown
    const flightNo = d.when === 'flight' ? (d.id === 'postflight' ? Math.max(1, flightsCount) : flightsCount + 1) : undefined;
    const run = await startRun(job, d.id, flightNo);
    ui.runId = run.id;
    ui.view = 'console';
  }
</script>

<div style="display: flex; flex-direction: column; gap: 18px; max-width: 980px">
  <p class="sp-callout"><Icon name="info" /><span>{t('Read-and-do when flying alone; challenge-and-response with an observer. Any item that cannot be ticked stops the sequence, or is recorded as a deviation in the flight log.')}</span></p>
  {#each ['booking', 'survey', 'flight', 'end'] as when}
    {@const list = defs.filter((d) => d.when === when)}
    {#if list.length}
      <section>
        <p class="sp-eyebrow" style="margin-bottom: 8px">{t(WHEN[when])}</p>
        <div class="sp-card" style="overflow: hidden">
          {#each list as d (d.id)}
            {@const runs = runsOf(d)}
            {@const last = runs[0]}
            {@const s = stats(d, last)}
            <div class="row">
              <div style="flex-grow: 1; min-width: 0">
                <div style="font-weight: 600">{t(d.title)}</div>
                <div class="sp-small sp-muted">OM-CL {d.section} · {d.items.length} {t('items')}{last ? ` · ${t('last')} ${fmtTime(last.startedAt)}${last.flightNo ? ` · F${last.flightNo}` : ''}` : ''}{runs.length > 1 ? ` · ${runs.length} ${t('runs')}` : ''}</div>
              </div>
              {#if s.no}<span class="sp-chip sp-chip--warn">{s.no} {t('deviations')}</span>{/if}
              <span class={s.done === d.items.length ? 'sp-chip sp-chip--ok' : 'sp-chip'}>{s.done}/{d.items.length}</span>
              <button class="sp-btn sp-btn--secondary sp-btn--sm" onclick={() => open(d)}>{last && !last.finishedAt ? t('Continue') : last ? t('Run again') : t('Start')}</button>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  {/each}
</div>

<style>
  .row { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .row:last-child { border-bottom: 0; }
</style>
