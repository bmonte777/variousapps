<script lang="ts">
  import { dayToDate, fmtDate, parseDayInput } from '../../lib/core/dates';
  import { openExternal } from '../../lib/platform';
  import { shared } from '../../lib/settings.svelte';
  import { store, type QuotaEntry } from '../../lib/store.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let { entry }: { entry: QuotaEntry | null } = $props();

  // A working copy; nothing is saved until "Save". (The editor is re-created per entry.)
  const src = (() => entry)();
  let f = $state({
    kind: src?.kind ?? 'service',
    name: src?.name ?? '',
    usedBy: src?.usedBy ?? '',
    plan: src?.plan ?? '',
    limits: src?.limits ?? '',
    renews: src?.renews ? fmtDate(dayToDate(src.renews)) : '',
    renewKind: src?.renewKind ?? 'renews',
    cost: src?.cost ?? '',
    dashboard: src?.dashboard ?? '',
    notes: src?.notes ?? '',
    remindDays: [...(src?.remindDays ?? shared.remindDays)] as number[],
  });
  let extraDay = $state('');
  let err = $state('');

  const PRESETS = [60, 30, 14, 7, 3, 1, 0];
  function toggleDay(d: number) {
    f.remindDays = f.remindDays.includes(d) ? f.remindDays.filter((x) => x !== d) : [...f.remindDays, d].sort((a, b) => b - a);
  }
  function addDay() {
    const n = Number(extraDay);
    if (Number.isInteger(n) && n >= 0 && n <= 365 && !f.remindDays.includes(n)) f.remindDays = [...f.remindDays, n].sort((a, b) => b - a);
    extraDay = '';
  }

  function save() {
    err = '';
    if (!f.name.trim()) {
      err = 'Give it a name.';
      return;
    }
    let day = '';
    if (f.renews.trim()) {
      const p = parseDayInput(f.renews);
      if (!p) {
        err = 'Write the date as dd/mm/yyyy, e.g. 31/12/2026.';
        return;
      }
      day = p;
    }
    if (f.dashboard && !/^https?:\/\//.test(f.dashboard.trim())) f.dashboard = 'https://' + f.dashboard.trim();
    const saved = store.upsertQuota({ id: src?.id, ...f, name: f.name.trim(), renews: day, remindDays: f.remindDays });
    ui.say('Saved', 'ok');
    ui.selQuota = ui.wide ? saved.id : null;
  }

  async function remove() {
    if (!src) return;
    if (await ui.ask(`Delete ${src.name}?`, 'It disappears from Quota on all your devices.', 'Delete', true)) {
      store.deleteQuota(src.id);
      ui.selQuota = null;
    }
  }
</script>

<form class="detail-page" onsubmit={(e) => { e.preventDefault(); save(); }}>
  <header class="row">
    {#if !ui.wide}
      <button type="button" class="icon-btn" aria-label="Back to Quota" onclick={() => (ui.selQuota = null)}><Icon name="back" /></button>
    {/if}
    <h1 class="grow">{src ? src.name : 'New entry'}</h1>
    {#if src?.auto}<span class="chip">Filled in by Hangar</span>{/if}
  </header>

  <div class="grid">
    <label class="field span2"><span class="label">Name</span><input id="q-name" type="text" bind:value={f.name} placeholder="football-data.org" /></label>
    <label class="field">
      <span class="label">Type</span>
      <select id="q-kind" bind:value={f.kind}>
        <option value="service">API / service</option>
        <option value="github-token">GitHub token</option>
        <option value="domain">Domain</option>
        <option value="hosting">Hosting / email</option>
      </select>
    </label>
    <label class="field"><span class="label">Used by (my apps)</span><input id="q-used" type="text" bind:value={f.usedBy} placeholder="Bet Predictor" /></label>
    <label class="field"><span class="label">Plan or free tier</span><input id="q-plan" type="text" bind:value={f.plan} placeholder="Free tier" /></label>
    <label class="field"><span class="label">Limits</span><input id="q-limits" type="text" bind:value={f.limits} placeholder="10 requests/min · 500/day" /></label>
    <label class="field">
      <span class="label">Date</span>
      <input id="q-date" type="text" inputmode="numeric" bind:value={f.renews} placeholder="dd/mm/yyyy" />
    </label>
    <label class="field">
      <span class="label">On that date it…</span>
      <select id="q-rkind" bind:value={f.renewKind}>
        <option value="renews">renews</option>
        <option value="expires">expires</option>
        <option value="pauses">pauses (inactivity)</option>
      </select>
    </label>
    <label class="field"><span class="label">Cost</span><input id="q-cost" type="text" bind:value={f.cost} placeholder="Free / €12 a year" /></label>
    <label class="field span2">
      <span class="label">Dashboard link</span>
      <div class="row">
        <input id="q-dash" type="url" bind:value={f.dashboard} placeholder="https://…" />
        {#if f.dashboard}<button type="button" class="btn" aria-label="Open the dashboard" onclick={() => openExternal(f.dashboard)}><Icon name="external" /></button>{/if}
      </div>
    </label>
    <label class="field span2"><span class="label">Notes</span><textarea id="q-notes" bind:value={f.notes} placeholder="Where the key is used, how to renew…"></textarea></label>
  </div>

  <fieldset class="panel stack">
    <legend class="label">Remind me before the date</legend>
    <div class="row wrap">
      {#each [...new Set([...PRESETS, ...f.remindDays])].sort((a, b) => b - a) as d (d)}
        <button type="button" class="btn small" class:primary={f.remindDays.includes(d)} aria-pressed={f.remindDays.includes(d)} onclick={() => toggleDay(d)}>
          {d === 0 ? 'On the day' : `${d} d`}
        </button>
      {/each}
      <span class="row" style="gap:6px">
        <input id="q-extra" type="number" min="0" max="365" style="width:90px" bind:value={extraDay} placeholder="days" aria-label="Other number of days" />
        <button type="button" class="btn small" onclick={addDay}><Icon name="plus" size={18} />Add</button>
      </span>
    </div>
    <p class="small muted">Notifications arrive at 09:00 on those days{f.remindDays.length ? '' : ' — none chosen, so only the Due soon list will show it'}.</p>
  </fieldset>

  {#if err}<p class="err">{err}</p>{/if}

  <div class="row wrap">
    <button type="submit" class="btn primary"><Icon name="check" />Save</button>
    <button type="button" class="btn" onclick={() => (ui.selQuota = null)}>Cancel</button>
    <div class="grow"></div>
    {#if src}<button type="button" class="btn danger" onclick={remove}><Icon name="trash" />Delete</button>{/if}
  </div>
</form>

<style>
  .detail-page {
    padding: 16px 16px 40px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 820px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .span2 {
    grid-column: 1 / -1;
  }
  @media (max-width: 520px) {
    .grid {
      grid-template-columns: 1fr;
    }
  }
  fieldset {
    margin: 0;
  }
  legend {
    padding: 0 4px;
  }
  .err {
    color: var(--fail);
    font-weight: 600;
    margin: 0;
  }
</style>
