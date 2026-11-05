<script lang="ts">
  import { store } from '../../lib/data.svelte';
  import { exportIcs, icsToRoster } from '../../lib/ics.ts';
  import { parseDelimited, type Sheet } from '../../lib/importer.ts';
  import type { ShiftKind, ShiftType } from '../../lib/models.ts';
  import { describePattern, endAfterMonths, generatePattern, parsePattern } from '../../lib/pattern.ts';
  import { pickFiles, saveFile } from '../../lib/platform';
  import { saveSynced, synced } from '../../lib/settings.svelte';
  import { readWorkbook } from '../../lib/sheet.ts';
  import { ui } from '../../lib/ui.svelte';
  import { addDays, fmtDate, fmtShortDate, today } from '../../lib/time.ts';
  import Icon from '../Icon.svelte';
  import ImportWizard from '../ImportWizard.svelte';
  import DateInput from '../DateInput.svelte';
  import TimeInput from '../TimeInput.svelte';

  let wizard = $state<{ sheets: Sheet[]; name: string; source: 'import' | 'paste' } | null>(null);
  let pasted = $state('');

  async function importFile() {
    try {
      const files = await pickFiles(['.xlsx', '.xls', '.ods', '.csv', '.tsv', '.txt'], false);
      if (!files.length) return;
      const f = files[0];
      const sheets = readWorkbook(await f.bytes(), f.name);
      if (!sheets.length) return ui.say('That file has no cells to read.', 'error');
      wizard = { sheets, name: f.name, source: 'import' };
    } catch (e) {
      ui.say(`Couldn't read the file: ${(e as Error).message}`, 'error');
    }
  }
  async function fromClipboard() {
    try {
      pasted = await navigator.clipboard.readText();
    } catch {
      ui.say('Long-press the box below and choose Paste.', 'info');
    }
  }
  function usePaste() {
    const g = parseDelimited(pasted);
    if (!g.length) return ui.say('Paste some cells first.', 'error');
    wizard = { sheets: [{ name: 'Pasted cells', grid: g }], name: '', source: 'paste' };
  }

  // ---------- pattern ----------
  let patText = $state('2 days, 2 nights, 4 off');
  let patStart = $state(today());
  let patMonths = $state(3);
  const pat = $derived(parsePattern(patText, store.types));
  $effect(() => {
    if (pat.start) patStart = pat.start;
  });
  const patEnd = $derived(endAfterMonths(patStart, Math.max(1, patMonths || 1)));
  const patPreview = $derived(pat.steps.length ? generatePattern(pat.steps, patStart, addDays(patStart, 15)) : []);
  function applyPattern() {
    const days = generatePattern(pat.steps, patStart, patEnd);
    if (!days.length) return;
    store.setDays(days);
    ui.say(`Pattern set from ${fmtDate(patStart)} to ${fmtDate(patEnd)} (${days.length} days)`, 'ok');
    ui.month = patStart.slice(0, 7);
  }

  // ---------- calendar files ----------
  async function importIcs() {
    try {
      const files = await pickFiles(['.ics'], false);
      if (!files.length) return;
      const text = new TextDecoder().decode(await files[0].bytes());
      const r = icsToRoster(text, store.types);
      if (!r.days.length) return ui.say('No shifts found in that calendar file.', 'error');
      store.setDays(r.days);
      ui.say(`Imported ${r.days.length} days from the calendar${r.skipped ? ` (${r.skipped} events skipped)` : ''}`, 'ok');
    } catch (e) {
      ui.say(`Couldn't read the calendar: ${(e as Error).message}`, 'error');
    }
  }
  async function exportCal() {
    const days = Object.values(store.days).filter((d) => !d.deleted && d.date >= addDays(today(), -31));
    if (!days.length) return ui.say('No roster to export yet.', 'error');
    try {
      const where = await saveFile('shiftclock-roster.ics', exportIcs(days, store.types), 'text/calendar');
      ui.say(`Saved to ${where}`, 'ok');
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') ui.say((e as Error).message, 'error');
    }
  }

  // ---------- shift types ----------
  let editing = $state<ShiftType | null>(null);
  function newType() {
    editing = { id: 'x' + Date.now().toString(36), code: '', name: '', start: '08:00', end: '16:00', color: '#6A7BD8', kind: 'work', updatedAt: 0 };
  }
  function saveType() {
    if (!editing) return;
    const t = editing;
    if (!t.code.trim() || !t.name.trim()) return ui.say('Give the shift a code and a name.', 'error');
    if (store.liveTypes.some((x) => x.id !== t.id && x.code.toUpperCase() === t.code.trim().toUpperCase())) return ui.say(`Code ${t.code} is already used.`, 'error');
    store.upsertType({ ...t, code: t.code.trim(), name: t.name.trim() });
    editing = null;
  }
  function removeType(t: ShiftType) {
    const used = Object.values(store.days).some((d) => !d.deleted && d.typeId === t.id);
    if (used && !confirm(`${t.code} · ${t.name} is used in your roster. Remove it anyway? Those days will show as "No roster".`)) return;
    store.deleteType(t.id);
    editing = null;
  }
  function forgetMapping() {
    synced.mapping = null;
    saveSynced();
    ui.say('Saved mapping forgotten — the next import asks again.');
  }
  const KINDS: [ShiftKind, string][] = [['work', 'Work — plan around it'], ['off', 'Day off'], ['standby', 'On call — shown, plan unchanged']];
  const rosterCount = $derived(Object.values(store.days).filter((d) => !d.deleted).length);
</script>

<div class="page">
  <header>
    <div class="label">Roster</div>
    <h1>Get your roster in</h1>
    <p class="muted" style="margin:4px 0 0">{rosterCount ? `${rosterCount} days on file.` : 'Nothing on file yet.'} Four ways: a spreadsheet, pasted cells, a rotation pattern, or tapping days on the Month calendar.</p>
  </header>

  <section class="card stack">
    <h2>Spreadsheet</h2>
    <p class="muted small">.xlsx, .xls, .ods or .csv — a month grid (find your row) or a list with one row per day.</p>
    {#if synced.mapping}
      <div class="saved row wrap"><Icon name="check" size={18} /><span class="grow">Saved mapping: {synced.mapping.layout === 'grid' ? `month grid, row “${synced.mapping.rowLabel}”${synced.mapping.valueMode === 'times' ? ', start/end hours' : ''}` : 'one row per day'} · {Object.keys(synced.mapping.codeMap).length} codes. Next file imports in one tap.</span><button class="btn small ghost" type="button" onclick={forgetMapping}>Forget</button></div>
    {/if}
    <div class="row wrap"><button class="btn primary" type="button" onclick={importFile}><Icon name="upload" size={18} />Import file</button></div>
  </section>

  <section class="card stack">
    <h2>Paste cells</h2>
    <p class="muted small">Select the cells in Excel or Google Sheets (include your name and the day cells), copy, then paste here.</p>
    <textarea bind:value={pasted} placeholder="Paste here…" aria-label="Pasted cells"></textarea>
    <div class="row wrap">
      <button class="btn" type="button" onclick={fromClipboard}><Icon name="paste" size={18} />Paste from clipboard</button>
      <button class="btn primary" type="button" disabled={!pasted.trim()} onclick={usePaste}>Continue<Icon name="right" size={18} /></button>
    </div>
  </section>

  <section class="card stack">
    <h2>Rotation pattern</h2>
    <label class="field"><span>Pattern — e.g. “2 days, 2 nights, 4 off, starting 10/11” or “2M 2N 4F”</span><input type="text" bind:value={patText} /></label>
    <div class="grid2">
      <div class="field"><span>Starting</span><DateInput value={patStart} label="Starting" onchange={(v) => (patStart = v)} /></div>
      <label class="field"><span>Repeat for (months)</span><input type="number" min="1" max="24" bind:value={patMonths} /></label>
    </div>
    {#each pat.errors as e (e)}<p class="err">{e}</p>{/each}
    {#if pat.steps.length}
      <p class="muted small">{describePattern(pat.steps, store.types)} — {fmtDate(patStart)} to {fmtDate(patEnd)}. Replaces those days.</p>
      <div class="strip">
        {#each patPreview as d (d.date)}
          {@const t = store.typeMap[d.typeId]}
          <span class="pd"><small class="num">{fmtShortDate(d.date)}</small><span class="chip" style="background:{t?.color}">{t?.code}</span></span>
        {/each}
      </div>
      <div class="row"><button class="btn primary" type="button" onclick={applyPattern}><Icon name="repeat" size={18} />Apply pattern</button></div>
    {/if}
    <p class="muted small">For one-off swaps, overtime or holidays, tap the day on the Month calendar.</p>
  </section>

  <section class="card stack">
    <h2>Calendar file (.ics)</h2>
    <p class="muted small">Import shifts from another calendar, or export your roster to add to Google Calendar or Outlook.</p>
    <div class="row wrap">
      <button class="btn" type="button" onclick={importIcs}><Icon name="calendar" size={18} />Import .ics</button>
      <button class="btn" type="button" onclick={exportCal}><Icon name="download" size={18} />Export .ics</button>
    </div>
  </section>

  <section class="card stack">
    <div class="row"><h2 class="grow">Shift types</h2><button class="btn small" type="button" onclick={newType}><Icon name="plus" size={18} />Add</button></div>
    <p class="muted small">The codes on your roster are matched to these once, in the import wizard.</p>
    <ul class="types">
      {#each store.liveTypes as t (t.id)}
        <li>
          <button type="button" class="trow" onclick={() => (editing = { ...t })}>
            <span class="chip" style="background:{t.color}">{t.code}</span>
            <span class="grow"><b>{t.name}</b> <span class="muted num">{t.kind === 'off' ? 'day off' : `${t.start}–${t.end}`}{t.kind === 'standby' ? ' · on call' : ''}</span></span>
            <Icon name="right" size={18} />
          </button>
        </li>
      {/each}
    </ul>
    {#if editing}
      <div class="edit stack">
        <div class="grid3">
          <label class="field"><span>Code</span><input type="text" maxlength="6" bind:value={editing.code} /></label>
          <label class="field"><span>Name</span><input type="text" bind:value={editing.name} /></label>
          <label class="field"><span>Kind</span><select bind:value={editing.kind}>{#each KINDS as [k, l] (k)}<option value={k}>{l}</option>{/each}</select></label>
          {#if editing.kind !== 'off'}
            <div class="field"><span>Start</span><TimeInput value={editing.start} label="Start" onchange={(v) => editing && v && (editing.start = v)} /></div>
            <div class="field"><span>End (24:00 = midnight)</span><TimeInput value={editing.end} label="End" allow24 onchange={(v) => editing && v && (editing.end = v)} /></div>
          {/if}
          <label class="field"><span>Colour</span><input type="color" bind:value={editing.color} /></label>
        </div>
        <div class="row wrap">
          <button class="btn primary" type="button" onclick={saveType}><Icon name="check" size={18} />Save</button>
          <button class="btn" type="button" onclick={() => (editing = null)}>Cancel</button>
          <span class="grow"></span>
          {#if store.types.some((x) => x.id === editing!.id)}<button class="btn danger" type="button" onclick={() => removeType(editing!)}><Icon name="trash" size={18} />Remove</button>{/if}
        </div>
      </div>
    {/if}
  </section>
</div>

{#if wizard}
  <ImportWizard sheets={wizard.sheets} fileName={wizard.name} source={wizard.source} onclose={() => (wizard = null)} />
{/if}

<style>
  .small {
    font-size: 13px;
    margin: 0;
  }
  .err {
    color: var(--danger);
    font-size: 13px;
    margin: 0;
  }
  .saved {
    background: var(--surface2);
    padding: 6px 10px;
    border-radius: var(--radius);
    font-size: 13px;
  }
  .strip {
    display: flex;
    gap: 4px;
    overflow-x: auto;
    padding-bottom: 4px;
  }
  .pd {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 40px;
  }
  .pd small {
    font-size: 10px;
    color: var(--muted);
  }
  .types {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .trow {
    width: 100%;
    min-height: 48px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    text-align: left;
  }
  .edit {
    border-top: 1px solid var(--line);
    padding-top: 12px;
  }
</style>
