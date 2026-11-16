<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { fmtDate } from '../../lib/dates';
  import { canDo, loadLabel } from '../../lib/equipment';
  import { EQUIP_LABEL, FEEL_LABEL } from '../../lib/models';
  import { suggest } from '../../lib/progression';
  import { personalBests } from '../../lib/stats';
  import { ui } from '../../lib/ui.svelte';
  import Figure from '../Figure.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let { id }: { id: string } = $props();
  const ex = $derived(data.libById.get(id));
  const hist = $derived(data.history.get(id) || []);
  const pb = $derived(personalBests(data.sessions.filter((s) => s.entries.some((e) => e.exId === id)), data.equipment, data.libById).find((p) => p.exId === id));
  const sug = $derived(ex && canDo(ex, data.equipment, 'home') ? suggest(ex, data.equipment, 'home', hist) : null);
  const link = (v?: string) => (v && data.libById.has(v) ? data.libById.get(v) : null);

  async function remove() {
    if (!ex?.custom || !confirm(L('Delete “{0}”?', ex.name))) return;
    await data.remove(ex.id);
    ui.back();
  }
</script>

{#if !ex}
  <div class="page"><PageHead title={L('Exercise')} back /><p class="muted">{L('Not found.')}</p></div>
{:else}
  <div class="page">
    <PageHead title={tx(ex.name)} sub={`${L(EQUIP_LABEL[ex.equipment])} · ${L(ex.pattern)} · ${ex.mode === 'time' ? `${ex.secs} s` : L('{0}–{1} reps', ex.reps?.[0] ?? '', ex.reps?.[1] ?? '')}${ex.unilateral ? ' · ' + L('each side') : ''}`} back>
      {#snippet actions()}{#if ex.custom}<button class="iconbtn" aria-label={L('Edit')} onclick={() => ui.go('exercise-edit', ex.id)}><Icon name="edit" /></button><button class="iconbtn" aria-label={L('Delete')} onclick={remove}><Icon name="trash" /></button>{/if}{/snippet}
    </PageHead>
    <div class="grid-wide-2">
      <section class="card" style={`--fig-prop:var(--pat-${ex.pattern})`}>
        <div style="max-width:360px;width:100%;align-self:center"><Figure {ex} animate={true} /></div>
        <div class="row" style="justify-content:center;gap:6px">
          {#each ex.figure.frames as _, i (i)}<div class="thumb" style="width:76px;height:76px"><Figure {ex} frame={i} cls="thumb" /></div>{/each}
        </div>
        <div class="row wrap" style="gap:6px">
          <span class="tag"><span class="dot" style={`background:var(--pat-${ex.pattern})`}></span>{L(ex.pattern)}</span>
          {#each ex.muscles as m (m)}<span class="tag">{tx(m)}</span>{/each}
          {#if ex.impact}<span class="tag">{L('jumping')}</span>{/if}
        </div>
      </section>
      <div class="col" style="gap:16px">
        <section class="card">
          <span class="label">{L('Form cues')}</span>
          <ol style="margin:0;padding-left:22px;display:flex;flex-direction:column;gap:6px">{#each ex.cues as c (c)}<li>{tx(c)}</li>{/each}</ol>
          <span class="label">{L('Common mistakes')}</span>
          <ul style="margin:0;padding-left:22px;display:flex;flex-direction:column;gap:6px">{#each ex.mistakes as m (m)}<li>{tx(m)}</li>{/each}</ul>
        </section>
        <section class="card">
          <div class="grid2">
            <div class="col" style="gap:4px"><span class="label">{L('Easier')}</span>
              {#if link(ex.easier)}<button class="btn small" onclick={() => ui.go('exercise', ex.easier)}>{tx(link(ex.easier)?.name)}</button>{:else}<span>{tx(ex.easier) || '—'}</span>{/if}
            </div>
            <div class="col" style="gap:4px"><span class="label">{L('Harder')}</span>
              {#if link(ex.harder)}<button class="btn small" onclick={() => ui.go('exercise', ex.harder)}>{tx(link(ex.harder)?.name)}</button>{:else}<span>{tx(ex.harder) || '—'}</span>{/if}
            </div>
          </div>
        </section>
        <section class="card">
          <span class="label">{L('Your history')}</span>
          {#if pb}<div><b>{L('Best:')}</b> {tx(pb.label)} <span class="muted small">({fmtDate(pb.at)})</span></div>{/if}
          {#if sug}<div><b>{L('Next time:')}</b> {[sug.load ? tLoad(data.equipment, sug.load, ex) : '', sug.reps ? L('{0} reps', sug.reps) : '', sug.secs ? `${sug.secs} s` : ''].filter(Boolean).join(' · ')} <span class="muted small">— {tx(sug.reason)}</span></div>{/if}
          {#if !hist.length}<p class="muted small" style="margin:0">{L('Not done yet.')}</p>{/if}
          <div class="list">
            {#each hist.slice(0, 8) as h, i (i)}
              <div class="li" style="cursor:default;min-height:44px">
                <span class="small" style="width:92px">{fmtDate(h.at)}</span>
                <span class="grow small">{h.entry.sets.map((x) => (x.reps != null ? x.reps : x.secs + ' s') + (x.load ? ' @ ' + tLoad(data.equipment, x.load, ex) : '')).join(' · ')}</span>
                {#if h.entry.feel}<span class="tag">{L(FEEL_LABEL[h.entry.feel])}</span>{/if}
              </div>
            {/each}
          </div>
        </section>
      </div>
    </div>
  </div>
{/if}
