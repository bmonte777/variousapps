<script lang="ts">
  import { ANY, CATEGORIES, CONTINENTS, enduranceH, continentName } from '../lib/engine/aircraft.ts';
  import { HAULS, HAUL_IDS, haulWindows, MAX_FLIGHTS, type HaulChoice } from '../lib/engine/generate.ts';
  import * as U from '../lib/engine/units.ts';
  import { db } from '../lib/db.svelte.ts';
  import { aircraft, countryName, fixHaul, form, generate, run, saveForm, ui } from '../lib/state.svelte.ts';
  import AirportInput from './AirportInput.svelte';
  import Icon from './Icon.svelte';

  const ac = $derived(aircraft());
  const windows = $derived(haulWindows(ac));
  const names = $derived(CATEGORIES[form.category] || CATEGORIES.All);
  let why = $state('');

  const countriesFor = (cont: string) => {
    const idx = db.idx;
    if (!idx) return [];
    const list = cont === ANY ? idx.countries : [...new Set((idx.byContinent.get(cont) || []).map((a) => a.country))].sort();
    return list.map((c) => ({ code: c, name: countryName(c) })).sort((a, b) => a.name.localeCompare(b.name));
  };
  const depCountries = $derived(countriesFor(form.from));
  const arrCountries = $derived(countriesFor(form.to));

  function changed() {
    saveForm();
  }
  function pickCategory(c: string) {
    form.category = c;
    const list = CATEGORIES[c];
    if (!list.includes(form.aircraft)) form.aircraft = list[0];
    afterAircraft();
  }
  function afterAircraft() {
    const msg = fixHaul();
    if (msg) ui.say(msg, 'warn');
    if (!ac.cargo) form.cargo = false;
    why = '';
    changed();
  }
  function pickHaul(h: HaulChoice) {
    if (h !== 'mix' && !windows[h].ok) {
      why = windows[h].reason || '';
      return;
    }
    why = '';
    form.haul = h;
    changed();
  }
  function region(contKey: 'from' | 'to', ctryKey: 'depCountry' | 'arrCountry') {
    const list = countriesFor(form[contKey]).map((c) => c.code);
    if (form[ctryKey] && !list.includes(form[ctryKey])) form[ctryKey] = '';
    changed();
  }
  function swap() {
    [form.from, form.to] = [form.to, form.from];
    [form.depCountry, form.arrCountry] = [form.arrCountry, form.depCountry];
    [form.depCode, form.arrCode] = [form.arrCode, form.depCode];
    changed();
  }
  const routeLabel = () => {
    const side = (code: string, cont: string, ctry: string) => code || (ctry ? countryName(ctry) : cont === ANY ? 'Anywhere' : continentName(cont));
    return `${side(form.depCode.trim().toUpperCase(), form.from, form.depCountry)} → ${side(form.arrCode.trim().toUpperCase(), form.to, form.arrCountry)}`;
  };
  function go() {
    saveForm();
    generate(routeLabel());
  }
  function onLock() {
    if (!form.lock) run.lockedDep = null;
    changed();
  }
  const winText = (id: 'short' | 'medium' | 'long') => {
    const w = windows[id];
    if (!w.ok) return 'not possible';
    return id === 'short' ? `≤ ${U.nm(w.maxNm)}` : `${U.int(w.minNm)}–${U.int(w.maxNm)} nm`;
  };
  const both = $derived(!!form.depCode.trim() && !!form.arrCode.trim());
</script>

<form class="plan" onsubmit={(e) => { e.preventDefault(); go(); }}>
  <!-- 1 · aircraft -->
  <section class="section">
    <h3><span class="step">1</span><span class="label">Aircraft</span></h3>
    <div class="chips" role="tablist" aria-label="Aircraft category">
      {#each Object.keys(CATEGORIES) as c}
        <button type="button" class="chip" class:on={form.category === c} onclick={() => pickCategory(c)}>{c}</button>
      {/each}
    </div>
    <select class="select ac" bind:value={form.aircraft} onchange={afterAircraft} aria-label="Aircraft">
      {#each names as n}<option value={n}>{n}</option>{/each}
    </select>
    <div class="spec">
      <div><span class="label">Range</span><span class="num">{U.nm(ac.rangeNm)}</span></div>
      <div><span class="label">Cruise</span><span class="num">{U.speed(ac.cruiseKt)}</span></div>
      <div><span class="label">Endurance</span><span class="num">{U.hm(enduranceH(ac))}</span></div>
      <div><span class="label">Min runway</span><span class="num">{U.m(ac.minRunwayFt)} <small>{ac.paved ? 'paved' : 'any'}</small></span></div>
      <div><span class="label">Fuel</span><span class="num">{U.kg(ac.fuelCapLb)}</span></div>
      <div><span class="label">Burn</span><span class="num">{U.kgh(ac.fuelPph)}</span></div>
    </div>
  </section>

  <!-- 2 · flight length -->
  <section class="section">
    <h3><span class="step">2</span><span class="label">Flight length</span><span class="tiny muted grow" style="text-align:right">time at cruise</span></h3>
    <div class="seg">
      {#each HAUL_IDS as id}
        <button type="button" class:on={form.haul === id} class:off={!windows[id].ok} aria-disabled={!windows[id].ok} title={windows[id].reason || ''} onclick={() => pickHaul(id)}>
          <b>{HAULS[id].short}</b>
          <span class="tiny">{HAULS[id].range}</span>
          <span class="num">{winText(id)}</span>
        </button>
      {/each}
      <button type="button" class:on={form.haul === 'mix'} onclick={() => pickHaul('mix')}>
        <b>Mix</b>
        <span class="tiny">random</span>
        <span class="num">{HAUL_IDS.filter((h) => windows[h].ok).map((h) => HAULS[h].short[0]).join(' · ')}</span>
      </button>
    </div>
    {#if why}
      <p class="note why fade-in"><Icon name="lock" size={14} /> {why}</p>
    {/if}
    {#if both}<p class="tiny muted fixed">Both airports are fixed below, so flight length doesn't apply.</p>{/if}
  </section>

  <!-- 3 · route -->
  <section class="section">
    <h3><span class="step">3</span><span class="label">Route</span>
      <button type="button" class="btn ghost sm swapbtn" onclick={swap} title="Swap departure and arrival"><Icon name="swap" size={16} /> Swap</button>
    </h3>
    <div class="grid2">
      <label class="field"><span class="label">From</span>
        <select class="select" bind:value={form.from} onchange={() => region('from', 'depCountry')}>
          <option value={ANY}>Anywhere</option>
          {#each CONTINENTS as c}<option value={c.code}>{c.name}</option>{/each}
        </select>
      </label>
      <label class="field"><span class="label">Country</span>
        <select class="select" bind:value={form.depCountry} onchange={changed}>
          <option value="">Any country</option>
          {#each depCountries as c}<option value={c.code}>{c.name}</option>{/each}
        </select>
      </label>
      <label class="field"><span class="label">To</span>
        <select class="select" bind:value={form.to} onchange={() => region('to', 'arrCountry')}>
          <option value={ANY}>Anywhere</option>
          {#each CONTINENTS as c}<option value={c.code}>{c.name}</option>{/each}
        </select>
      </label>
      <label class="field"><span class="label">Country</span>
        <select class="select" bind:value={form.arrCountry} onchange={changed}>
          <option value="">Any country</option>
          {#each arrCountries as c}<option value={c.code}>{c.name}</option>{/each}
        </select>
      </label>
      <AirportInput label="Departure airport (optional)" bind:value={form.depCode} onchange={changed} />
      <AirportInput label="Arrival airport (optional)" align="right" bind:value={form.arrCode} onchange={changed} />
    </div>
  </section>

  <!-- 4 · options -->
  <section class="section">
    <h3><span class="step">4</span><span class="label">Options</span></h3>
    <label class="toggle">
      <input type="checkbox" bind:checked={form.majorOnly} onchange={changed} /><span class="sw"></span>
      <span class="txt"><span>Major airports only</span><span class="tiny muted">Airports that also have an IATA code</span></span>
    </label>
    <label class="toggle">
      <input type="checkbox" bind:checked={form.lock} onchange={onLock} /><span class="sw"></span>
      <span class="txt"><span>Lock departure</span><span class="tiny muted">{form.lock && run.lockedDep ? `Departing ${run.lockedDep.icao} · ${run.lockedDep.name}` : 'Keep the same departure for the next sets'}</span></span>
    </label>
    <label class="toggle" class:disabled={!ac.cargo}>
      <input type="checkbox" bind:checked={form.cargo} disabled={!ac.cargo} onchange={changed} /><span class="sw"></span>
      <span class="txt"><span>Cargo hubs only</span><span class="tiny muted">{ac.cargo ? 'Major freight airports' : 'For cargo aircraft'}</span></span>
    </label>
    <details class="more">
      <summary class="tiny">Distance limits {form.minNm || form.maxNm ? `· ${U.int(form.minNm || 0)}–${form.maxNm ? U.nm(form.maxNm) : 'max'}` : ''}</summary>
      <div class="grid2 lim">
        <label class="field"><span class="label">Min (nm)</span><input class="input num" type="number" min="0" step="50" bind:value={form.minNm} onchange={changed} /></label>
        <label class="field"><span class="label">Max (nm) · 0 = aircraft max</span><input class="input num" type="number" min="0" step="50" bind:value={form.maxNm} onchange={changed} /></label>
      </div>
    </details>
  </section>

  <!-- 5 · go -->
  <section class="section go">
    <div class="row">
      <div class="field">
        <span class="label">Flights</span>
        <div class="stepper">
          <button type="button" aria-label="Fewer" disabled={form.count <= 1} onclick={() => { form.count = Math.max(1, form.count - 1); changed(); }}>−</button>
          <span class="num">{form.count}</span>
          <button type="button" aria-label="More" disabled={form.count >= MAX_FLIGHTS} onclick={() => { form.count = Math.min(MAX_FLIGHTS, form.count + 1); changed(); }}>+</button>
        </div>
      </div>
      <button class="btn primary grow" type="submit" disabled={!db.idx || run.busy}>
        <Icon name="plane" size={18} /> Generate {form.count === 1 ? 'flight' : `${form.count} flights`}
      </button>
    </div>
    <p class="tiny muted hint">Any number from 1 to {MAX_FLIGHTS}. Results stay until you generate again.</p>
  </section>
</form>

<style>
  .plan { display: flex; flex-direction: column; }
  .ac { margin-top: 10px; height: 46px; font-weight: 600; font-size: 15.5px; }
  .spec { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 12px; margin-top: 12px; }
  .spec div { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .spec .num { font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .spec small { color: var(--muted); font-size: 11px; }
  .why { margin: 10px 0 0; display: flex; gap: 8px; align-items: flex-start; }
  .fixed { margin: 8px 0 0; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .swapbtn { margin-left: auto; }
  .more summary { cursor: pointer; color: var(--muted); padding: 6px 2px; }
  .lim { margin-top: 6px; }
  .go .row { align-items: flex-end; }
  .go .btn.primary { height: 46px; }
  .hint { margin: 8px 0 0; }
  @media (max-width: 420px) {
    .seg { grid-template-columns: repeat(2, 1fr); }
    .spec { grid-template-columns: repeat(2, 1fr); }
  }
</style>
