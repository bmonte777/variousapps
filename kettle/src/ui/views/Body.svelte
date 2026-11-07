<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { addDays, dayKey, fmtDate } from '../../lib/dates';
  import type { BodyEntry } from '../../lib/models';
  import { trend } from '../../lib/stats';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import LineChart from '../LineChart.svelte';
  import PageHead from '../PageHead.svelte';

  let date = $state(dayKey());
  let kg = $state<number | ''>('');
  let cm = $state<number | ''>('');
  const w = $derived(trend(data.body, 'weightKg'));
  const waist = $derived(trend(data.body, 'waistCm'));
  const last = $derived(data.body[0]);
  // the goal: about 0.5 kg a week down from the first entry
  const target = $derived(w && w.points.length ? (d: string) => w.points[0].value - (0.5 * (new Date(d).getTime() - new Date(w.points[0].date).getTime())) / (7 * 86400000) : undefined);
  const due = $derived(!last || last.date <= addDays(dayKey(), -7));

  async function add() {
    if (kg === '' && cm === '') return ui.say('Enter a weight or a waist measurement', 'error');
    const existing = data.body.find((b) => b.date === date);
    const e: BodyEntry = { id: existing?.id ?? data.newId('bd'), kind: 'body', createdAt: existing?.createdAt ?? 0, updatedAt: existing?.updatedAt ?? 0, date, weightKg: kg === '' ? existing?.weightKg : Number(kg), waistCm: cm === '' ? existing?.waistCm : Number(cm) };
    await data.save(e);
    kg = '';
    cm = '';
    ui.say('Saved', 'ok');
  }
</script>

<div class="page">
  <PageHead title="Body log" sub="Weekly weight and waist. Goal: about 0.5 kg a week." back={!ui.wide} />
  <section class="card">
    {#if due}<div class="callout">Time for this week's entry.</div>{/if}
    <div class="grid3">
      <label class="field"><span>Date</span><input type="date" bind:value={date} /></label>
      <label class="field"><span>Weight (kg)</span><input type="number" inputmode="decimal" step="0.1" bind:value={kg} placeholder={last?.weightKg ? String(last.weightKg) : '96.5'} /></label>
      <label class="field"><span>Waist (cm)</span><input type="number" inputmode="decimal" step="0.5" bind:value={cm} placeholder={last?.waistCm ? String(last.waistCm) : '102'} /></label>
    </div>
    <button class="btn primary" onclick={add}><Icon name="check" /> Save entry</button>
  </section>
  <div class="grid-wide-2">
    <section class="card">
      <div class="row between"><span class="label">Weight</span>{#if w && w.points.length > 1}<span class="small"><b>{w.slopePerWeek > 0 ? '+' : ''}{w.slopePerWeek.toFixed(2)} kg/week</b> trend</span>{/if}</div>
      {#if w}<LineChart points={w.points} fit={w.fit} {target} unit=" kg" label="Weight over time with trend line" />{:else}<p class="muted small" style="margin:0">No weight entries yet.</p>{/if}
      <span class="tiny muted">Solid: your entries · long dashes: trend · dots: 0.5 kg/week goal</span>
    </section>
    <section class="card">
      <div class="row between"><span class="label">Waist</span>{#if waist && waist.points.length > 1}<span class="small"><b>{waist.slopePerWeek > 0 ? '+' : ''}{waist.slopePerWeek.toFixed(2)} cm/week</b> trend</span>{/if}</div>
      {#if waist}<LineChart points={waist.points} fit={waist.fit} unit=" cm" label="Waist over time with trend line" />{:else}<p class="muted small" style="margin:0">No waist entries yet.</p>{/if}
    </section>
  </div>
  <section class="card">
    <span class="label">Entries</span>
    <div class="list">
      {#each data.body as b (b.id)}
        <div class="li" style="cursor:default">
          <span class="grow">{fmtDate(b.date)}</span><span>{b.weightKg != null ? b.weightKg + ' kg' : ''}</span><span class="muted" style="width:80px;text-align:right">{b.waistCm != null ? b.waistCm + ' cm' : ''}</span>
          <button class="iconbtn" aria-label="Delete entry" onclick={() => data.remove(b.id)}><Icon name="trash" /></button>
        </div>
      {/each}
    </div>
  </section>
</div>
