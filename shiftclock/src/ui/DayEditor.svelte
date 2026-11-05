<script lang="ts">
  import { store } from '../lib/data.svelte';
  import type { DayFlag } from '../lib/models.ts';
  import { ui } from '../lib/ui.svelte';
  import { addDays, fmtDate, WEEKDAYS_LONG, weekday } from '../lib/time.ts';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';
  import TimeInput from './TimeInput.svelte';

  let { date }: { date: string } = $props();

  type Kind = 'normal' | 'swap' | 'overtime' | 'holiday';
  let typeId = $state('');
  let start = $state('');
  let end = $state('');
  let kind = $state<Kind>('normal');
  let otStart = $state('');
  let otEnd = $state('');
  let note = $state('');
  let was = $state<string | undefined>(undefined);

  function load(d: string) {
    const r = store.day(d);
    typeId = r?.typeId || '';
    start = r?.start || '';
    end = r?.end || '';
    kind = (r?.flag as Kind) || 'normal';
    otStart = r?.extra?.start || '';
    otEnd = r?.extra?.end || '';
    note = r?.note || '';
    was = r?.was;
  }
  $effect(() => load(date));

  const type = $derived(typeId ? store.typeMap[typeId] : null);
  const holidayType = $derived(store.liveTypes.find((t) => t.kind === 'off' && /holiday|f[ée]rias|vacation/i.test(t.name)) || store.liveTypes.find((t) => t.kind === 'off'));

  function pick(id: string) {
    if (kind === 'swap' && !was) was = store.day(date)?.typeId;
    typeId = id;
    start = '';
    end = '';
  }
  function setKind(k: Kind) {
    const orig = store.day(date)?.typeId;
    if (k === 'holiday' && holidayType) {
      was = was || orig;
      typeId = holidayType.id;
      start = end = '';
    }
    if (k === 'swap') was = was || orig;
    if (k === 'normal') was = undefined;
    kind = k;
  }
  function save() {
    if (!typeId) {
      store.clearDay(date);
      ui.say(`${fmtDate(date)} cleared`);
      ui.editDate = null;
      return;
    }
    const t = store.typeMap[typeId];
    const flag: DayFlag | undefined = kind === 'normal' ? undefined : kind;
    store.setDay(date, {
      typeId,
      start: t && t.kind !== 'off' && start ? start : undefined,
      end: t && t.kind !== 'off' && (start || end) ? end || t.end : undefined,
      extra: kind === 'overtime' && otStart && otEnd ? { start: otStart, end: otEnd } : undefined,
      flag,
      was: kind === 'swap' || kind === 'holiday' ? was : undefined,
      note: note.trim() || undefined,
      src: 'manual',
    });
    ui.say(`${fmtDate(date)} saved`, 'ok');
    ui.editDate = null;
  }
  function openPlan() {
    ui.editDate = null;
    ui.openDay(date);
  }
  function clear() {
    store.clearDay(date);
    ui.say(`${fmtDate(date)} cleared`);
    ui.editDate = null;
  }
</script>

<Sheet title="{WEEKDAYS_LONG[weekday(date)]} {fmtDate(date)}" onclose={() => (ui.editDate = null)}>
  <div class="row">
    <button class="btn small" type="button" onclick={() => (ui.editDate = addDays(date, -1))}><Icon name="left" size={18} />Previous</button>
    <span class="grow"></span>
    <button class="btn small" type="button" onclick={() => (ui.editDate = addDays(date, 1))}>Next<Icon name="right" size={18} /></button>
  </div>

  <div class="field">
    <span>Change type</span>
    <div class="seg">
      {#each [['normal', 'Normal'], ['swap', 'Swap'], ['overtime', 'Overtime'], ['holiday', 'Holiday']] as [k, l] (k)}
        <button type="button" class:on={kind === k} onclick={() => setKind(k as Kind)}>{l}</button>
      {/each}
    </div>
    {#if kind === 'swap'}<small class="muted">Swapped shift — pick the shift you're working instead{was ? ` (was ${store.typeMap[was]?.code ?? '–'})` : ''}.</small>{/if}
    {#if kind === 'holiday'}<small class="muted">Marked as {holidayType?.name ?? 'a day off'}{was ? ` (was ${store.typeMap[was]?.code ?? '–'})` : ''}.</small>{/if}
  </div>

  <div class="field">
    <span>Shift</span>
    <div class="types">
      {#each store.liveTypes as t (t.id)}
        <button type="button" class="tbtn" class:on={typeId === t.id} onclick={() => pick(t.id)} aria-pressed={typeId === t.id}>
          <span class="chip" style="background:{t.color}">{t.code}</span>
          <span class="tn"><b>{t.name}</b><small class="muted num">{t.kind === 'off' ? 'off' : `${t.start}–${t.end}`}</small></span>
        </button>
      {/each}
    </div>
  </div>

  {#if type && type.kind !== 'off'}
    <div class="grid2">
      <div class="field"><span>Start (this day only)</span><TimeInput value={start} placeholder={type.start} label="Start" onchange={(v) => (start = v)} /></div>
      <div class="field"><span>End</span><TimeInput value={end} placeholder={type.end} label="End" allow24 onchange={(v) => (end = v)} /></div>
    </div>
    {#if !start && !end}<small class="muted">Uses the usual {type.start}–{type.end}. Set times to change just this day.</small>{/if}
  {/if}

  {#if kind === 'overtime'}
    <div class="grid2">
      <div class="field"><span>Overtime from</span><TimeInput value={otStart} label="Overtime from" onchange={(v) => (otStart = v)} /></div>
      <div class="field"><span>to</span><TimeInput value={otEnd} label="Overtime to" allow24 onchange={(v) => (otEnd = v)} /></div>
    </div>
    <small class="muted">Or simply change the shift's own end time above if the overtime extends it.</small>
  {/if}

  <label class="field"><span>Note</span><input type="text" bind:value={note} placeholder="e.g. covering for Ana" /></label>

  <div class="row wrap">
    <button class="btn primary" type="button" onclick={save}><Icon name="check" size={18} />Save</button>
    <button class="btn danger" type="button" onclick={clear}><Icon name="trash" size={18} />Clear day</button>
    <span class="grow"></span>
    <button class="btn ghost" type="button" onclick={openPlan}>Open plan</button>
  </div>
</Sheet>

<style>
  .types {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 6px;
  }
  .tbtn {
    min-height: 52px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid var(--line);
    background: var(--surface);
    border-radius: var(--radius);
    text-align: left;
  }
  .tbtn.on {
    border: 2px solid var(--accent);
    background: var(--surface2);
  }
  .tn {
    display: flex;
    flex-direction: column;
    font-size: 13px;
    line-height: 1.2;
  }
</style>
