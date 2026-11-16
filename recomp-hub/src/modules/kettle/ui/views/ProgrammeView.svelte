<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { addDays, dayKey, fmtDate, fmtShort } from '../../lib/dates';
  import { GOAL_LABEL, type Programme } from '../../lib/models';
  import { isDeload, nextProgrammeDay, programmeWeek } from '../../lib/programme';
  import { startProgramme } from '../../lib/start';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let { id }: { id: string } = $props();
  const p = $derived(data.get<Programme>(id));
  const today = dayKey();
  const week = $derived(p ? programmeWeek(p, today) : 0);
  const next = $derived(p ? nextProgrammeDay(p, data.sessions, today) : null);
  const done = $derived(p ? data.sessions.filter((s) => s.programmeId === p.id) : []);

  async function setActive(on: boolean) {
    if (!p) return;
    await data.saveMany([...data.programmes.filter((x) => x.active && x.id !== p.id).map((x) => ({ ...x, active: false })), { ...p, active: on }]);
  }
  async function remove() {
    if (!p || !confirm(L('Delete “{0}”? Logged sessions stay in your history.', tx(p.name)))) return;
    await data.remove(p.id);
    ui.back();
  }
</script>

{#if !p}
  <div class="page"><PageHead title={L('Programme')} back /><p class="muted">{L('Not found.')}</p></div>
{:else}
  <div class="page">
    <PageHead title={tx(p.name)} sub={`${L(GOAL_LABEL[p.goal])} · ${L('{0}×/week', p.daysPerWeek)} · ${L('{0} min', p.minutes)} · ${L('from {0}', fmtDate(p.startDate))}`} back>
      {#snippet actions()}<button class="iconbtn" aria-label={L('Delete programme')} onclick={remove}><Icon name="trash" /></button>{/snippet}
    </PageHead>
    <div class="row wrap">
      {#if next && week >= 0 && week < p.weeks}<button class="btn primary big" onclick={() => startProgramme(p)}><Icon name="play" /> {L('Start {0}', tx(p.days[next.day]?.name))}</button>{/if}
      <label class="chip"><input type="checkbox" checked={p.active} onchange={(e) => setActive((e.target as HTMLInputElement).checked)} /> {L('Active programme')}</label>
    </div>
    <section class="card">
      <span class="label">{L('Weeks')}</span>
      <div class="chips">
        {#each Array(p.weeks) as _, w (w)}
          {@const n = done.filter((s) => s.programmeWeek === w).length}
          <span class="chip" style={`cursor:default;${w === week ? 'outline:3px solid var(--accent-text);' : ''}${n >= p.daysPerWeek ? 'background:var(--accent);color:var(--on-accent);border-color:var(--accent)' : ''}`}>
            {L('W{0} · {1}{2} · {3}/{4}', w + 1, fmtShort(addDays(p.startDate, w * 7)), isDeload(p, w) ? ' · ' + L('deload') : '', n, p.daysPerWeek)}
          </span>
        {/each}
      </div>
      <span class="tiny muted">{L('Each block of weeks adds sets or rounds and work time; loads and reps follow your “too easy / just right / too hard” ratings. Deload weeks drop a set and lighten the reps.')}</span>
    </section>
    <div class="grid-wide-2">
      {#each p.days as d, i (i)}
        <section class="card">
          <div class="row between"><h3 class="display">{tx(d.name)}</h3>{#if next?.day === i && week >= 0 && week < p.weeks}<span class="tag">{L('Next')}</span>{/if}</div>
          {#each d.plan.blocks.filter((b) => b.kind !== 'warmup' && b.kind !== 'cooldown') as b, k (k)}
            <span class="tiny muted">{tx(b.name)}{b.rounds > 1 ? ' · ' + L('{0} rounds', b.rounds) : ''}</span>
            <div class="list">
              {#each b.items as it (it.exId)}
                {@const ex = data.libById.get(it.exId)}
                <button class="li" style="min-height:44px" onclick={() => ui.go('exercise', it.exId)}>
                  <span class="dot" style={`background:var(--pat-${ex?.pattern})`}></span>
                  <span class="grow">{tx(ex?.name)}</span>
                  <span class="small muted">{b.kind === 'straight' ? `${it.sets} × ` : ''}{it.secs ? it.secs + ' s' : it.reps}{it.load ? ' · ' + tLoad(data.equipment, it.load, ex) : ''}</span>
                </button>
              {/each}
            </div>
          {/each}
        </section>
      {/each}
    </div>
  </div>
{/if}
