<script lang="ts">
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { BAND_COLOURS, dumbbellWeights, fmtKg } from '../../lib/equipment';
  import type { EquipmentSet } from '../../lib/models';
  import { uid } from '../../lib/models';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let { firstRun = false }: { firstRun?: boolean } = $props();

  let eq: EquipmentSet = $state(JSON.parse(JSON.stringify(data.equipment)));
  let kbIn = $state('');
  let dbIn = $state('');
  let timer: ReturnType<typeof setTimeout> | null = null;

  function changed() {
    if (firstRun) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => data.saveEquipment($state.snapshot(eq) as EquipmentSet), 500);
  }
  const num = (s: string) => Number(String(s).replace(',', '.'));

  function addKb() {
    const v = num(kbIn);
    if (!(v > 0 && v < 100)) return ui.say(L('Enter the kettlebell weight in kg'), 'error');
    if (!eq.kettlebells.includes(v)) eq.kettlebells = [...eq.kettlebells, v].sort((a, b) => a - b);
    kbIn = '';
    changed();
  }
  function addDb() {
    const v = num(dbIn);
    if (!(v > 0 && v < 100)) return ui.say(L('Enter the dumbbell weight in kg'), 'error');
    if (!eq.dumbbells.fixed.includes(v)) eq.dumbbells.fixed = [...eq.dumbbells.fixed, v].sort((a, b) => a - b);
    dbIn = '';
    changed();
  }
  function addBand(preset = BAND_COLOURS[eq.bands.length % BAND_COLOURS.length]) {
    eq.bands = [...eq.bands, { id: uid('band_'), colour: preset.colour, hex: preset.hex, kg: preset.kg, type: 'loop', carry: true }];
    changed();
  }
  function addRope() {
    eq.ropes = [...eq.ropes, { id: uid('rope_'), label: eq.ropes.length ? L('Weighted rope') : L('Speed rope'), kg: eq.ropes.length ? 0.5 : 0.1, carry: true }];
    changed();
  }
  function addAnchor() {
    eq.trx.anchors = [...eq.trx.anchors, { id: uid('anc_'), name: eq.trx.anchors.length ? L('Tree in the park') : L('Door at home'), place: eq.trx.anchors.length ? 'outdoors' : 'home' }];
    changed();
  }
  async function finish() {
    eq.setupDone = true;
    await data.saveEquipment($state.snapshot(eq) as EquipmentSet);
    ui.say(L('Equipment saved'), 'ok');
    ui.go('today');
  }
  const dbList = $derived(dumbbellWeights(eq));
</script>

<div class="page">
  {#if firstRun}
    <PageHead title={L('Your equipment')} sub={L('Enter exactly what you own. Every session is built only from this kit — and outdoors only from what you mark as “take outdoors”. You can change it any time under Equipment.')} />
  {:else}
    <PageHead title={L('Equipment')} sub={L('Sessions only use what is here. “Take outdoors” marks what you carry.')} back={!ui.wide} />
  {/if}

  <div class="grid-wide-2">
    <section class="card">
      <div class="row between"><h2 class="display">{L('Kettlebells')}</h2><span class="muted small">{eq.kettlebells.length || 'none'}</span></div>
      <div class="chips">
        {#each eq.kettlebells as kg (kg)}
          <span class="chip" style="cursor:default">{fmtKg(kg)}
            <button class="iconbtn" style="min-width:32px;min-height:32px" aria-label={L('Remove {0} kg', kg)} onclick={() => ((eq.kettlebells = eq.kettlebells.filter((x) => x !== kg)), changed())}><Icon name="close" size={16} /></button>
          </span>
        {/each}
      </div>
      <div class="row">
        <input type="number" inputmode="decimal" placeholder={L('kg, e.g. 16')} bind:value={kbIn} aria-label={L('Kettlebell weight in kg')} onkeydown={(e) => e.key === 'Enter' && addKb()} />
        <button class="btn" onclick={addKb}><Icon name="plus" /> {L('Add')}</button>
      </div>
      <label class="toggle"><span>{L('Take kettlebells outdoors')}</span><input type="checkbox" bind:checked={eq.kbCarry} onchange={changed} /></label>
    </section>

    <section class="card">
      <h2 class="display">{L('Dumbbells')}</h2>
      <div class="seg" role="group" aria-label={L('Dumbbell type')}>
        {#each [['none', 'None'], ['fixed', 'Fixed pairs'], ['adjustable', 'Adjustable']] as [v, l] (v)}
          <button aria-pressed={eq.dumbbells.mode === v} onclick={() => ((eq.dumbbells.mode = v as EquipmentSet['dumbbells']['mode']), changed())}>{L(l)}</button>
        {/each}
      </div>
      {#if eq.dumbbells.mode === 'fixed'}
        <div class="chips">
          {#each eq.dumbbells.fixed as kg (kg)}
            <span class="chip" style="cursor:default">{fmtKg(kg)}
              <button class="iconbtn" style="min-width:32px;min-height:32px" aria-label={L('Remove {0} kg', kg)} onclick={() => ((eq.dumbbells.fixed = eq.dumbbells.fixed.filter((x) => x !== kg)), changed())}><Icon name="close" size={16} /></button>
            </span>
          {/each}
        </div>
        <div class="row">
          <input type="number" inputmode="decimal" placeholder={L('kg per dumbbell')} bind:value={dbIn} aria-label={L('Dumbbell weight in kg')} onkeydown={(e) => e.key === 'Enter' && addDb()} />
          <button class="btn" onclick={addDb}><Icon name="plus" /> {L('Add')}</button>
        </div>
      {:else if eq.dumbbells.mode === 'adjustable'}
        <div class="grid3">
          <label class="field"><span>{L('From (kg)')}</span><input type="number" inputmode="decimal" bind:value={eq.dumbbells.min} oninput={changed} /></label>
          <label class="field"><span>{L('To (kg)')}</span><input type="number" inputmode="decimal" bind:value={eq.dumbbells.max} oninput={changed} /></label>
          <label class="field"><span>{L('Step (kg)')}</span><input type="number" inputmode="decimal" bind:value={eq.dumbbells.step} oninput={changed} /></label>
        </div>
        <div class="muted small">{L('{0} settings: {1}{2} kg', dbList.length, dbList.slice(0, 6).map((w) => w).join(', '), dbList.length > 6 ? ' … ' + dbList[dbList.length - 1] : '')}</div>
      {/if}
      {#if eq.dumbbells.mode !== 'none'}<label class="toggle"><span>{L('Take dumbbells outdoors')}</span><input type="checkbox" bind:checked={eq.dumbbells.carry} onchange={changed} /></label>{/if}
    </section>

    <section class="card">
      <div class="row between"><h2 class="display">{L('Bands')}</h2><button class="btn small" onclick={() => addBand()}><Icon name="plus" /> {L('Band')}</button></div>
      {#if !eq.bands.length}<p class="muted small" style="margin:0">{L('No bands yet.')}</p>{/if}
      {#each eq.bands as b, i (b.id)}
        <div class="col card alt flat" style="gap:8px;padding:12px">
          <div class="row">
            <span class="dot" style={`width:22px;height:22px;background:${b.hex};border:1px solid var(--line-strong)`}></span>
            <select aria-label={L('Band colour')} value={b.colour} onchange={(e) => {
              const c = BAND_COLOURS.find((x) => x.colour === (e.target as HTMLSelectElement).value);
              if (c) { b.colour = c.colour; b.hex = c.hex; }
              changed();
            }}>
              {#each BAND_COLOURS as c (c.colour)}<option value={c.colour}>{L(c.colour)}</option>{/each}
            </select>
            <button class="iconbtn" aria-label={L('Remove band')} onclick={() => ((eq.bands = eq.bands.filter((_, k) => k !== i)), changed())}><Icon name="trash" /></button>
          </div>
          <div class="grid2">
            <label class="field"><span>{L('Resistance (kg)')}</span><input type="number" inputmode="decimal" bind:value={b.kg} oninput={changed} /></label>
            <label class="field"><span>{L('Type')}</span>
              <select bind:value={b.type} onchange={changed}><option value="loop">{L('Long loop')}</option><option value="tube">{L('Tube with handles')}</option><option value="mini">{L('Mini band')}</option></select>
            </label>
          </div>
          <label class="toggle"><span>{L('Take outdoors')}</span><input type="checkbox" bind:checked={b.carry} onchange={changed} /></label>
        </div>
      {/each}
    </section>

    <section class="card">
      <h2 class="display">{L('TRX')}</h2>
      <label class="toggle"><span>{L('I have a TRX')}</span><input type="checkbox" bind:checked={eq.trx.owned} onchange={changed} /></label>
      {#if eq.trx.owned}
        <span class="label">{L('Anchor points')}</span>
        {#each eq.trx.anchors as a, i (a.id)}
          <div class="row">
            <input type="text" bind:value={a.name} aria-label={L('Anchor name')} oninput={changed} />
            <select bind:value={a.place} aria-label={L('Where')} style="width:auto" onchange={changed}><option value="home">{L('Home')}</option><option value="outdoors">{L('Outdoors')}</option><option value="both">{L('Both')}</option></select>
            <button class="iconbtn" aria-label={L('Remove anchor')} onclick={() => ((eq.trx.anchors = eq.trx.anchors.filter((_, k) => k !== i)), changed())}><Icon name="trash" /></button>
          </div>
        {/each}
        <button class="btn small" onclick={addAnchor}><Icon name="plus" /> {L('Anchor point')}</button>
        <label class="toggle"><span>{L('Take the TRX outdoors')}</span><input type="checkbox" bind:checked={eq.trx.carry} onchange={changed} /></label>
        {#if eq.trx.carry && !eq.trx.anchors.some((a) => a.place !== 'home')}<p class="muted small" style="margin:0">{L('Add an outdoor anchor (a tree or post) so TRX exercises can be used outside.')}</p>{/if}
      {/if}
    </section>

    <section class="card">
      <div class="row between"><h2 class="display">{L('Jump ropes')}</h2><button class="btn small" onclick={addRope}><Icon name="plus" /> {L('Rope')}</button></div>
      {#if !eq.ropes.length}<p class="muted small" style="margin:0">{L('No ropes yet.')}</p>{/if}
      {#each eq.ropes as r, i (r.id)}
        <div class="row wrap">
          <input type="text" bind:value={r.label} aria-label={L('Rope name')} oninput={changed} style="flex:2;min-width:140px" />
          <label class="row" style="flex:1;min-width:120px"><input type="number" inputmode="decimal" step="0.05" bind:value={r.kg} aria-label={L('Rope weight in kg')} oninput={changed} /><span class="muted">{L('kg')}</span></label>
          <label class="row small"><input type="checkbox" bind:checked={r.carry} onchange={changed} /> {L('Outdoors')}</label>
          <button class="iconbtn" aria-label={L('Remove rope')} onclick={() => ((eq.ropes = eq.ropes.filter((_, k) => k !== i)), changed())}><Icon name="trash" /></button>
        </div>
      {/each}
    </section>
  </div>

  {#if firstRun}
    <button class="btn primary big block" onclick={finish}><Icon name="check" /> {L('Save my equipment')}</button>
    <p class="muted small" style="margin:0;text-align:center">{L('Bodyweight exercises are always available, even with nothing entered.')}</p>
  {/if}
</div>
