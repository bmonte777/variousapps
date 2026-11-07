<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { fmtDate, fmtTime } from '../../lib/dates';
  import { loadLabel } from '../../lib/equipment';
  import { FEEL_LABEL, GOAL_LABEL, type Feel, type SessionLog } from '../../lib/models';
  import { sessionSets, sessionVolume } from '../../lib/stats';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let { id }: { id: string } = $props();
  const s = $derived(data.get<SessionLog>(id));
  async function setFeel(i: number, f: Feel) {
    if (!s) return;
    const copy: SessionLog = JSON.parse(JSON.stringify(s));
    copy.entries[i].feel = f;
    await data.save(copy);
  }
  async function remove() {
    if (!s || !confirm('Delete this session from your history?')) return;
    await data.remove(s.id);
    ui.back();
  }
</script>

{#if !s}
  <div class="page"><PageHead title="Session" back /><p class="muted">Not found.</p></div>
{:else}
  <div class="page">
    <PageHead title={s.title} sub={`${fmtDate(s.startedAt)} ${fmtTime(s.startedAt)}–${fmtTime(s.endedAt)} · ${GOAL_LABEL[s.goal]} · ${s.place === 'outdoors' ? 'Outdoors' : 'Home'} · ${s.energy} energy`} back>
      {#snippet actions()}<button class="iconbtn" aria-label="Delete session" onclick={remove}><Icon name="trash" /></button>{/snippet}
    </PageHead>
    <div class="grid3">
      <div class="card"><span class="num" style="font-size:36px">{Math.round((s.endedAt - s.startedAt) / 60000)}</span><span class="tiny muted">minutes</span></div>
      <div class="card"><span class="num" style="font-size:36px">{sessionSets(s)}</span><span class="tiny muted">sets</span></div>
      <div class="card"><span class="num" style="font-size:36px">{sessionVolume(s)}</span><span class="tiny muted">kg moved</span></div>
    </div>
    <section class="card">
      {#each s.entries as e, i (i)}
        {@const ex = data.libById.get(e.exId)}
        <div class="col" style="gap:6px;padding:8px 0;border-bottom:var(--border) solid var(--line)">
          <div class="row between"><b>{e.name}{e.skipped ? ' · skipped' : ''}{e.swappedFrom ? ' · swapped in' : ''}</b><span class="tag"><span class="dot" style={`background:var(--pat-${e.pattern})`}></span>{e.pattern}</span></div>
          <div class="small">{e.sets.map((x, k) => `${k + 1}: ${x.reps != null ? x.reps + ' reps' : x.secs + ' s'}${x.load ? ' @ ' + loadLabel(data.equipment, x.load, ex) : ''}`).join(' · ') || '—'}</div>
          {#if !e.skipped}
            <div class="chips">{#each ['easy', 'right', 'hard'] as f (f)}<button class="chip" aria-pressed={e.feel === f} onclick={() => setFeel(i, f as Feel)}>{FEEL_LABEL[f as Feel]}</button>{/each}</div>
          {/if}
        </div>
      {/each}
    </section>
  </div>
{/if}
