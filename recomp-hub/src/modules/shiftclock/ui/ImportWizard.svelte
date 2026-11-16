<script lang="ts">
  import { L, tx } from '../../../lib/tr.svelte';
  import { untrack } from 'svelte';
  import { store } from '../lib/data.svelte';
  import { applyMapping, detect, findRow, IGNORE, NOTE, pickRow, seedCodes, tokensFor, toRosterDays, defaultMonth, type ImportMapping, type Sheet } from '../lib/importer.ts';
  import { saveSynced, synced } from '../lib/settings.svelte';
  import { ui } from '../lib/ui.svelte';
  import { MONTHS, monthDays, weekday, WEEKDAYS } from '../lib/time.ts';
  import Icon from './Icon.svelte';
  import Sheet_ from './Sheet.svelte';

  let { sheets, fileName, source, onclose }: { sheets: Sheet[]; fileName: string; source: 'import' | 'paste'; onclose: () => void } = $props();

  let sheetIdx = $state(0);
  let mapping = $state<ImportMapping>({ layout: 'grid', codeMap: {} });
  let rows = $state<{ index: number; label: string; preview: string[] }[]>([]);
  let notes = $state<string[]>([]);
  let year = $state(new Date().getFullYear());
  let month = $state(new Date().getMonth() + 1);
  let step = $state<'layout' | 'codes' | 'preview'>('layout');
  let usedSaved = $state(false);
  let remember = $state(true);
  let replaceMonth = $state(false);

  const grid = $derived(sheets[sheetIdx]?.grid || []);
  const types = $derived(store.liveTypes);
  const colName = (c: number) => (c >= 26 ? String.fromCharCode(64 + Math.floor(c / 26)) : '') + String.fromCharCode(65 + (c % 26));

  function start(useSaved: boolean) {
    const det = detect(grid, fileName, store.types);
    notes = det.notes;
    rows = det.rows;
    const ym = det.month || defaultMonth();
    year = ym.year;
    month = ym.month;
    const saved = synced.mapping;
    if (useSaved && saved && saved.layout === det.layout && (saved.layout === 'list' || findRow(grid, saved) >= 0)) {
      const m: ImportMapping = JSON.parse(JSON.stringify(saved));
      seedCodes(grid, m, store.types);
      mapping = m;
      usedSaved = true;
      step = unknownTokens().length ? 'codes' : 'preview';
    } else {
      mapping = det.mapping;
      usedSaved = false;
      step = 'layout';
    }
  }
  $effect(() => {
    void sheetIdx;
    untrack(() => start(true));
  });

  function switchLayout(l: 'list' | 'grid') {
    if (l === mapping.layout) return;
    if (l === 'grid') {
      mapping = { layout: 'grid', labelCol: 0, firstDayCol: 1, dayHeaderRow: null, valueMode: 'codes', endRowOffset: null, noteRowOffset: null, codeMap: mapping.codeMap };
      rows = grid.map((r, i) => ({ index: i, label: r[0] || '', preview: r.slice(1, 11) })).filter((r) => r.label);
    } else {
      mapping = { layout: 'list', dateCol: 0, codeCol: 1, startCol: null, endCol: null, firstRow: 0, dateOrder: 'dmy', codeMap: mapping.codeMap };
    }
  }

  function chooseRow(i: number) {
    pickRow(grid, mapping, i, store.types);
    mapping = { ...mapping };
  }

  const myRow = $derived(mapping.layout === 'grid' ? findRow(grid, mapping) : -1);
  const tokens = $derived(tokensFor(grid, mapping));
  function unknownTokens() {
    const t = tokensFor(grid, mapping);
    return [...t.main, ...t.notes].filter((k) => !(k in mapping.codeMap));
  }
  const result = $derived(applyMapping(grid, mapping, store.types, mapping.layout === 'grid' ? { year, month } : undefined));
  const parsed = $derived(toRosterDays(result.days, source));
  const byDate = $derived(new Map(parsed.map((d) => [d.date, d])));
  const months = $derived([...new Set(parsed.map((d) => d.date.slice(0, 7)))].sort());

  function setCode(tok: string, v: string) {
    mapping.codeMap = { ...mapping.codeMap, [tok]: v };
  }

  function save() {
    if (!parsed.length) return;
    if (replaceMonth) for (const m of months) {
      const [y, mo] = m.split('-').map(Number);
      const ds = monthDays(y, mo);
      store.clearRange(ds[0], ds[ds.length - 1]);
    }
    store.setDays(parsed);
    if (remember) {
      synced.mapping = { ...JSON.parse(JSON.stringify(mapping)), savedAt: Date.now() };
      saveSynced();
    }
    const label = months.map((m) => `${L(MONTHS[+m.slice(5) - 1])} ${m.slice(0, 4)}`).join(', ');
    ui.say(L('Imported {0} days · {1}', parsed.length, label), 'ok');
    ui.month = months[0] || ui.month;
    ui.go('month');
    onclose();
  }

  const offsetOpts = [null, 1, 2, 3];
</script>

<Sheet_ title={step === 'preview' ? L('Check and save') : step === 'codes' ? L('What the roster codes mean') : L('Map your roster')} onclose={onclose} wide>
  {#if sheets.length > 1}
    <label class="field"><span>{L('Sheet')}</span>
      <select bind:value={sheetIdx}>{#each sheets as s, i (i)}<option value={i}>{s.name}</option>{/each}</select>
    </label>
  {/if}

  {#if usedSaved && step === 'preview'}
    <div class="note row"><Icon name="check" size={18} /><span class="grow">{L('Using your saved mapping.')}{mapping.rowLabel ? ' ' + L('(row “{0}”)', mapping.rowLabel) : ''}</span><button class="btn small" type="button" onclick={() => start(false)}>{L('Change mapping')}</button></div>
  {/if}

  {#if step === 'layout'}
    <div class="field">
      <span>{L('How is the roster laid out?')}</span>
      <div class="seg">
        <button type="button" class:on={mapping.layout === 'grid'} onclick={() => switchLayout('grid')}>{L('Month grid · days across')}</button>
        <button type="button" class:on={mapping.layout === 'list'} onclick={() => switchLayout('list')}>{L('List · one row per day')}</button>
      </div>
    </div>
    {#each notes as n (n)}<p class="muted small">{tx(n)}</p>{/each}

    <div class="peek scroll" aria-label={L('The first rows of the sheet')}>
      <table>
        <thead><tr><th></th>{#each Array.from({ length: Math.min(14, Math.max(...grid.map((r) => r.length), 1)) }) as _, c (c)}<th>{colName(c)}</th>{/each}</tr></thead>
        <tbody>
          {#each grid.slice(0, 14) as r, i (i)}
            <tr class:mine={i === myRow} class:endrow={myRow >= 0 && mapping.endRowOffset != null && i === myRow + mapping.endRowOffset} class:noterow={myRow >= 0 && mapping.noteRowOffset != null && i === myRow + mapping.noteRowOffset}>
              <th>{i + 1}</th>{#each Array.from({ length: Math.min(14, Math.max(...grid.map((x) => x.length), 1)) }) as _, c (c)}<td>{r[c] || ''}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    {#if mapping.layout === 'grid'}
      <div class="field">
        <span>{L('Which row is yours?')}</span>
        <div class="rows">
          {#each rows as r (r.index)}
            <button type="button" class="rowbtn" class:on={r.index === myRow} onclick={() => chooseRow(r.index)}>
              <b>{r.label}</b><span class="num muted">{L('row {0} · {1}', r.index + 1, r.preview.slice(0, 7).join(' '))}</span>
            </button>
          {/each}
        </div>
      </div>
      {#if myRow >= 0}
        <div class="grid3">
          <label class="field"><span>{L('Your row holds')}</span>
            <select bind:value={mapping.valueMode}><option value="codes">{L('Shift codes (M, T, N…)')}</option><option value="times">{L('Start hours (8, 16, 0…)')}</option></select>
          </label>
          <label class="field"><span>{L('End hours are on')}</span>
            <select bind:value={mapping.endRowOffset}>{#each offsetOpts as o (o)}<option value={o}>{o == null ? L('No end row') : L('Row {0} (+{1})', myRow + 1 + o, o)}</option>{/each}</select>
          </label>
          <label class="field"><span>{L('Notes / extra codes on')}</span>
            <select bind:value={mapping.noteRowOffset}>{#each offsetOpts as o (o)}<option value={o}>{o == null ? L('No notes row') : L('Row {0} (+{1})', myRow + 1 + o, o)}</option>{/each}</select>
          </label>
          <label class="field"><span>{L('Day 1 is in column')}</span>
            <select bind:value={mapping.firstDayCol} disabled={mapping.dayHeaderRow != null}>{#each Array.from({ length: 6 }) as _, c (c)}<option value={c}>{colName(c)}</option>{/each}</select>
          </label>
          <label class="field"><span>{L('Month')}</span>
            <select bind:value={month}>{#each MONTHS as m, i (m)}<option value={i + 1}>{L(m)}</option>{/each}</select>
          </label>
          <label class="field"><span>{L('Year')}</span><input type="number" bind:value={year} min="2020" max="2100" /></label>
        </div>
      {/if}
    {:else}
      <div class="grid3">
        {#each [['dateCol', 'Date column'], ['codeCol', 'Shift code column'], ['startCol', 'Start time column'], ['endCol', 'End time column']] as [k, l] (k)}
          <label class="field"><span>{L(l)}</span>
            <select bind:value={(mapping as unknown as Record<string, number | null>)[k]}>
              {#if k !== 'dateCol'}<option value={null}>{L('None')}</option>{/if}
              {#each Array.from({ length: Math.max(...grid.map((r) => r.length), 1) }) as _, c (c)}<option value={c}>{colName(c)} · {grid[mapping.firstRow ?? 0]?.[c] || ''}</option>{/each}
            </select>
          </label>
        {/each}
        <label class="field"><span>{L('Dates are written')}</span>
          <select bind:value={mapping.dateOrder}><option value="dmy">{L('dd/mm/yyyy')}</option><option value="mdy">{L('mm/dd/yyyy')}</option></select>
        </label>
      </div>
    {/if}

    <div class="row">
      <span class="grow"></span>
      <button class="btn primary" type="button" disabled={mapping.layout === 'grid' && myRow < 0} onclick={() => (step = tokens.main.length + tokens.notes.length ? 'codes' : 'preview')}>{L('Next')}<Icon name="right" size={18} /></button>
    </div>
  {:else if step === 'codes'}
    <p class="muted small">{L('Say once what each code means. It’s remembered for next month. Hours (8, 16…) are matched to your shift types automatically.')}</p>
    <table class="plain">
      <thead><tr><th>{L('Code')}</th><th>{L('Means')}</th><th>{L('Seen')}</th></tr></thead>
      <tbody>
        {#each [...tokens.main.map((t) => [t, false] as const), ...tokens.notes.map((t) => [t, true] as const)] as [tok, isNote] (tok)}
          <tr class:unknown={!(tok in mapping.codeMap)}>
            <td><b class="num">{tok}</b></td>
            <td>
              <select value={mapping.codeMap[tok] ?? '__'} onchange={(e) => setCode(tok, (e.currentTarget as HTMLSelectElement).value)}>
                {#if !(tok in mapping.codeMap)}<option value="__" disabled>{L('Choose…')}</option>{/if}
                {#each types as t (t.id)}<option value={t.id}>{t.code} · {t.name}</option>{/each}
                <option value={NOTE}>{L('Keep as a note')}</option>
                <option value={IGNORE}>{L('Ignore')}</option>
              </select>
            </td>
            <td class="muted">{isNote ? L('notes row') : L('your row')}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <div class="row">
      <button class="btn" type="button" onclick={() => (step = 'layout')}><Icon name="left" size={18} />{L('Back')}</button>
      <span class="grow"></span>
      <button class="btn primary" type="button" disabled={unknownTokens().length > 0} onclick={() => (step = 'preview')}>{L('Preview')}<Icon name="right" size={18} /></button>
    </div>
  {:else}
    {#each result.warnings as w (w)}<div class="warn">{tx(w)}</div>{/each}
    {#if result.unknown.length}<div class="warn">{L('Codes without a meaning yet: {0} —', result.unknown.join(', '))} <button class="linkish" type="button" onclick={() => (step = 'codes')}>{L('set them')}</button></div>{/if}
    {#if mapping.layout === 'grid'}
      <div class="row wrap">
        <label class="field"><span>{L('Month')}</span><select bind:value={month}>{#each MONTHS as m, i (m)}<option value={i + 1}>{L(m)}</option>{/each}</select></label>
        <label class="field" style="max-width:120px"><span>{L('Year')}</span><input type="number" bind:value={year} /></label>
      </div>
    {/if}
    {#each months as m (m)}
      {@const ds = monthDays(+m.slice(0, 4), +m.slice(5))}
      <h3>{L(MONTHS[+m.slice(5) - 1])} {m.slice(0, 4)}</h3>
      <div class="cal">
        {#each WEEKDAYS as w (w)}<div class="label c">{L(w)}</div>{/each}
        {#each Array.from({ length: weekday(ds[0]) }) as _, i (i)}<div></div>{/each}
        {#each ds as d (d)}
          {@const r = byDate.get(d)}
          {@const t = r ? store.typeMap[r.typeId] : null}
          <div class="pc" class:empty={!r}>
            <span class="dn num">{+d.slice(8)}</span>
            {#if t}<span class="chip" style="background:{t.color}">{t.code}</span>{/if}
            {#if r && (r.start || r.end)}<span class="tm num">{r.start || t?.start}–{r.end || t?.end}</span>{/if}
            {#if r?.note}<span class="nt" title={r.note}>{r.note}</span>{/if}
          </div>
        {/each}
      </div>
    {/each}
    {#if !parsed.length}<p class="warn">{L('Nothing to import with this mapping — go back and check the row and codes.')}</p>{/if}
    <label class="check"><input type="checkbox" bind:checked={remember} />{L('Remember this mapping, so next month imports in one tap')}</label>
    <label class="check"><input type="checkbox" bind:checked={replaceMonth} />{L('Clear these months first (otherwise days not in the file are kept)')}</label>
    <div class="row">
      <button class="btn" type="button" onclick={() => (step = 'codes')}><Icon name="left" size={18} />{L('Codes')}</button>
      <button class="btn" type="button" onclick={() => (step = 'layout')}>{L('Layout')}</button>
      <span class="grow"></span>
      <button class="btn primary" type="button" disabled={!parsed.length} onclick={save}><Icon name="check" size={18} />{L('Save {0} days', parsed.length)}</button>
    </div>
  {/if}
</Sheet_>

<style>
  .small {
    font-size: 13px;
    margin: 0;
  }
  .note {
    background: var(--surface2);
    padding: 8px 12px;
    border-radius: var(--radius);
    font-size: 14px;
  }
  .warn {
    background: var(--surface2);
    border-left: 3px solid var(--danger);
    padding: 8px 12px;
    font-size: 14px;
  }
  .linkish {
    background: none;
    border: none;
    color: var(--accent);
    text-decoration: underline;
    padding: 0;
    min-height: 0;
  }
  .peek {
    max-height: 240px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .peek table {
    border-collapse: collapse;
    font-family: var(--font-num);
    font-size: 12px;
  }
  .peek th,
  .peek td {
    border: 1px solid var(--line);
    padding: 3px 6px;
    white-space: nowrap;
    min-width: 28px;
    text-align: center;
  }
  .peek th {
    background: var(--surface2);
    color: var(--muted);
    position: sticky;
    top: 0;
  }
  .peek tr.mine td {
    background: var(--accent);
    color: var(--on-accent);
  }
  .peek tr.endrow td {
    background: var(--surface2);
    font-weight: 700;
  }
  .peek tr.noterow td {
    background: var(--surface2);
    font-style: italic;
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 260px;
    overflow-y: auto;
  }
  .rowbtn {
    min-height: 48px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    padding: 6px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    text-align: left;
  }
  .rowbtn.on {
    border: 2px solid var(--accent);
    background: var(--surface2);
  }
  .rowbtn span {
    font-size: 12px;
  }
  tr.unknown td {
    background: var(--surface2);
  }
  .cal {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 3px;
  }
  .c {
    text-align: center;
  }
  .pc {
    border: 1px solid var(--line);
    border-radius: calc(var(--radius) * 0.6);
    background: var(--surface);
    min-height: 64px;
    padding: 3px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }
  .pc.empty {
    opacity: 0.45;
  }
  .dn {
    font-size: 11px;
    align-self: flex-start;
    font-weight: 700;
  }
  .tm {
    font-size: 9.5px;
    color: var(--muted);
  }
  .nt {
    font-size: 9.5px;
    color: var(--muted);
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
