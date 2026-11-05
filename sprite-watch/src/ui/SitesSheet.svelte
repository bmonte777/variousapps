<script lang="ts">
  import { addSite, removeSite, selectSite, settings, useMyLocation } from '../lib/store.svelte.ts';
  import { searchPlaces, type Place } from '../lib/geocode.ts';
  import Icon from './Icon.svelte';

  let { onclose }: { onclose: () => void } = $props();

  let query = $state('');
  let results = $state<Place[]>([]);
  let busy = $state(false);
  let message = $state('');
  let lat = $state('');
  let lon = $state('');
  let name = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;

  function onInput() {
    clearTimeout(timer);
    message = '';
    if (query.trim().length < 2) {
      results = [];
      return;
    }
    timer = setTimeout(async () => {
      busy = true;
      try {
        results = await searchPlaces(query);
        if (!results.length) message = 'No places found';
      } catch (e) {
        message = e instanceof Error ? e.message : 'Search failed';
      } finally {
        busy = false;
      }
    }, 350);
  }

  function pick(p: Place) {
    addSite({ name: p.name, lat: Math.round(p.lat * 1000) / 1000, lon: Math.round(p.lon * 1000) / 1000 });
    onclose();
  }

  async function gps() {
    busy = true;
    message = '';
    try {
      await useMyLocation();
      onclose();
    } catch (e) {
      message = e instanceof Error ? e.message : 'Could not get your location';
    } finally {
      busy = false;
    }
  }

  function addManual() {
    const la = Number(lat.replace(',', '.'));
    const lo = Number(lon.replace(',', '.'));
    if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 89 || Math.abs(lo) > 180) {
      message = 'Enter latitude between -89 and 89 and longitude between -180 and 180';
      return;
    }
    addSite({ name: name.trim() || `${la.toFixed(2)}, ${lo.toFixed(2)}`, lat: la, lon: lo });
    onclose();
  }
</script>

<div class="sheet-scrim" role="presentation" onclick={onclose} onkeydown={() => {}}>
  <div class="sheet" role="dialog" aria-label="Observing sites" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={() => {}}>
    <div class="row between" style="margin-bottom:12px">
      <strong style="font-size:18px">Observing sites</strong>
      <button class="icon-btn" onclick={onclose} aria-label="Close"><Icon name="close" /></button>
    </div>

    {#each settings.sites as s (s.id)}
      <div class="list-item" class:on={s.id === settings.siteId}>
        <button class="row grow" style="background:none;border:0;padding:0;text-align:left" onclick={() => { selectSite(s.id); onclose(); }}>
          <Icon name={s.id === 'gps' ? 'crosshair' : 'pin'} />
          <div class="grow">
            <div style="font-weight:700">{s.name}</div>
            <div class="muted num" style="font-size:12px">{s.lat.toFixed(3)}, {s.lon.toFixed(3)}</div>
          </div>
        </button>
        {#if settings.sites.length > 1}
          <button class="icon-btn" style="width:34px;height:34px" onclick={() => removeSite(s.id)} aria-label={`Remove ${s.name}`}><Icon name="trash" size={18} /></button>
        {/if}
      </div>
    {/each}

    <button class="btn ghost" style="width:100%;margin:4px 0 16px" onclick={gps} disabled={busy}><Icon name="crosshair" size={18} /> Use my location</button>

    <div class="field">
      <label for="place">Add a place by name</label>
      <input id="place" type="search" placeholder="e.g. Monsaraz, Sagres, Serra da Estrela" bind:value={query} oninput={onInput} />
    </div>
    {#each results as p (p.lat + ',' + p.lon)}
      <button class="list-item" onclick={() => pick(p)}>
        <Icon name="plus" size={18} />
        <div class="grow">
          <div style="font-weight:700">{p.name}</div>
          <div class="muted" style="font-size:12px">{p.detail}</div>
        </div>
      </button>
    {/each}

    <div class="label" style="margin-top:14px">Or enter coordinates</div>
    <div class="row" style="gap:8px;margin-bottom:8px">
      <input type="text" inputmode="decimal" placeholder="Latitude" bind:value={lat} />
      <input type="text" inputmode="decimal" placeholder="Longitude" bind:value={lon} />
    </div>
    <div class="row" style="gap:8px">
      <input type="text" placeholder="Name (optional)" bind:value={name} />
      <button class="btn" onclick={addManual}>Add</button>
    </div>
    {#if message}<p class="muted" style="margin:12px 0 0;font-size:13px">{message}</p>{/if}
  </div>
</div>
