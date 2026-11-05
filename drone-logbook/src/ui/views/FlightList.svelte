<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { fmtDate, fmtDist, fmtDur, fmtHeight, fmtTime } from '../../lib/geo';
  import { importState, retryPending } from '../../lib/importer.svelte';
  import type { Flight } from '../../lib/models';
  import { settings } from '../../lib/settings.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import Thumb from '../Thumb.svelte';
  import TrackThumb from '../TrackThumb.svelte';

  let q = $state('');
  let tag = $state('');
  let year = $state('');

  const years = $derived([...new Set(data.flights.map((f) => String(new Date(f.startTime).getFullYear())))]);
  const allTags = $derived([...new Set(data.flights.flatMap((f) => f.tags))].sort());
  const list = $derived.by(() => {
    const s = q.trim().toLowerCase();
    return data.flights.filter((f) => {
      if (tag && !f.tags.includes(tag)) return false;
      if (year && String(new Date(f.startTime).getFullYear()) !== year) return false;
      if (!s) return true;
      return [f.place, f.notes, f.aircraftName, f.tags.join(' '), f.battery?.sn, data.batteryBySn(f.battery?.sn)?.name, fmtDate(f.startTime)].join(' ').toLowerCase().includes(s);
    });
  });
  const totals = $derived({ n: list.length, s: list.reduce((a, f) => a + f.durationS, 0), d: list.reduce((a, f) => a + f.distanceM, 0) });

  function band(f: Flight): string {
    for (const t of f.tags) {
      const c = data.tagColor(t);
      if (c) return c;
    }
    const ac = data.aircraftBySn(f.aircraftSn);
    return ac?.color || 'var(--accent2)';
  }
  function cover(f: Flight) {
    return data.mediaFor(f.id).find((m) => m.thumbPath && m.source === 'drone')?.thumbPath || data.mediaFor(f.id).find((m) => m.thumbPath)?.thumbPath;
  }
  const card = $derived(ui.theme.card);
  let retrying = $state(false);
</script>

<div class="head">
  <h1>Flights</h1>
  <span class="label num">{totals.n} · {(totals.s / 3600).toFixed(1)} h · {fmtDist(totals.d)}</span>
</div>

{#if importState.pending}
  <div class="banner">
    <Icon name="alert" size={18} />
    <div class="grow">
      <b>{importState.pending} encrypted log{importState.pending === 1 ? '' : 's'} waiting</b>
      <div class="s">{settings.djiApiKey ? 'They decode as soon as the device is online.' : 'Add your DJI key in Settings to decode them.'}</div>
    </div>
    {#if settings.djiApiKey}
      <button
        class="btn small"
        disabled={retrying}
        onclick={async () => {
          retrying = true;
          const n = await retryPending();
          retrying = false;
          ui.say(n ? `${n} flight${n === 1 ? '' : 's'} decoded` : 'Still waiting — check the key and connection', n ? 'ok' : 'info');
        }}>{retrying ? 'Decoding…' : 'Retry'}</button
      >
    {:else}
      <button class="btn small" onclick={() => ui.go('settings')}>Settings</button>
    {/if}
  </div>
{/if}

{#if data.flights.length}
  <div class="filters">
    <input class="input" placeholder="Search place, tag, note, pack…" bind:value={q} />
    <div class="chips row wrap">
      {#if years.length > 1}
        <select class="input yr" bind:value={year} aria-label="Year">
          <option value="">All years</option>
          {#each years as y (y)}<option value={y}>{y}</option>{/each}
        </select>
      {/if}
      {#each allTags as t (t)}
        <button class="chip" class:on={tag === t} onclick={() => (tag = tag === t ? '' : t)}>
          <span class="dot" style="background:{data.tagColor(t) || 'var(--accent2)'}"></span>{t}
        </button>
      {/each}
    </div>
  </div>
{/if}

<div class="cards {card}">
  {#each list as f (f.id)}
    {#if card === 'strip'}
      <button class="strip-card" onclick={() => ui.go('flight', f.id)} style="--band:{band(f)}">
        <span class="bandbar"></span>
        <span class="cell c1">
          <span class="lbl">{f.aircraftName || 'AIRCRAFT'}</span>
          <span class="big num">{fmtTime(f.startTime)}</span>
          <span class="sm num">{fmtDate(f.startTime, { day: '2-digit', month: 'short', year: '2-digit' })}</span>
        </span>
        <span class="cell c2">
          <span class="lbl">Site</span>
          <span class="place">{f.place || '—'}</span>
          <span class="sm">{f.tags.join(' · ') || ' '}</span>
        </span>
        <span class="cell c3 num">
          <span class="lbl">Dur</span><span class="big">{fmtDur(f.durationS)}</span>
        </span>
        <span class="cell c4 num">
          <span class="lbl">Alt</span><span class="big">{Math.round(f.maxHeightM)}</span>
        </span>
        <span class="cell c5 num">
          <span class="lbl">Dist</span><span class="big">{fmtDist(f.distanceM)}</span>
        </span>
      </button>
    {:else if card === 'photo'}
      <button class="photo-card" onclick={() => ui.go('flight', f.id)}>
        <span class="ph">
          {#if cover(f)}<Thumb path={cover(f)} />{:else}<span class="trk"><TrackThumb preview={f.preview} w={320} h={180} /></span>{/if}
          {#if f.rating}<span class="rate">{'★'.repeat(f.rating)}</span>{/if}
        </span>
        <span class="body">
          <span class="t">{f.place || 'Flight'}</span>
          <span class="s">{fmtDate(f.startTime, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · {fmtTime(f.startTime)}</span>
          <span class="meta num">{fmtDur(f.durationS)} · {fmtDist(f.distanceM)} · {fmtHeight(f.maxHeightM)}</span>
          {#if f.tags.length}<span class="tags">{#each f.tags as t (t)}<span class="tg">{t}</span>{/each}</span>{/if}
        </span>
      </button>
    {:else}
      <button class="row-card" onclick={() => ui.go('flight', f.id)} style="--band:{band(f)}">
        <span class="mini"><TrackThumb preview={f.preview} w={84} h={64} /></span>
        <span class="body">
          <span class="t">{f.place || 'Flight'}</span>
          <span class="s">{fmtDate(f.startTime)} · {fmtTime(f.startTime)}{f.rating ? ' · ' + '★'.repeat(f.rating) : ''}</span>
          <span class="meta num">
            <span>{fmtDur(f.durationS)}</span><span>{fmtDist(f.distanceM)}</span><span>▲{fmtHeight(f.maxHeightM)}</span>
          </span>
          {#if f.tags.length}<span class="tags">{#each f.tags as t (t)}<span class="tg" style="--tc:{data.tagColor(t) || 'var(--accent2)'}">{t}</span>{/each}</span>{/if}
        </span>
      </button>
    {/if}
  {:else}
    <div class="empty">
      {#if data.flights.length}
        No flights match.
      {:else}
        <p><b>No flights yet.</b></p>
        <p>Copy the FlightRecord folder from the DJI controller and import it — every flight logs itself.</p>
        <button class="btn primary" onclick={() => ui.go('import')}><Icon name="import" size={18} /> Import flight records</button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    margin: 6px 0 12px;
  }
  .banner {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--warn) 14%, var(--surface));
    color: var(--text);
    margin-bottom: 12px;
  }
  .banner .s {
    font-size: 13px;
    color: var(--muted);
  }
  .filters {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 12px;
  }
  .yr {
    width: auto;
    min-height: 36px;
    padding: 4px 10px;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .cards.photo {
    display: grid;
    grid-template-columns: 1fr;
    gap: 14px;
  }

  /* default / panel / survey / drawing */
  .row-card {
    display: flex;
    gap: 12px;
    align-items: stretch;
    width: 100%;
    text-align: left;
    padding: 10px;
    border-radius: var(--radius);
    border: var(--border) solid var(--line);
    background: var(--surface2);
    min-height: 84px;
  }
  .mini {
    width: 84px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
    border-radius: calc(var(--radius) - 1px);
    background: var(--map-bg);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1;
  }
  .t {
    font-weight: 700;
    font-size: 16px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .s {
    font-size: 13px;
    color: var(--muted);
  }
  .meta {
    display: flex;
    gap: 12px;
    font-size: 14px;
    font-weight: 600;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 2px;
  }
  .tg {
    font-size: 11.5px;
    font-weight: 700;
    padding: 1px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--tc, var(--accent2)) 18%, transparent);
    color: var(--text);
  }

  /* Altimeter: avionics panel rows */
  :global([data-card='panel']) .row-card {
    border-left: 3px solid var(--accent2);
    background: var(--surface2);
  }
  :global([data-card='panel']) .row-card .meta span:first-child {
    color: var(--accent-text);
  }
  :global([data-card='panel']) .mini {
    background: var(--bg);
    border: 1px solid var(--line);
  }

  /* Contour: survey sheet entries with a burnt-orange index mark */
  :global([data-card='survey']) .row-card {
    background: var(--surface);
    border: 1px solid var(--line-strong);
    box-shadow: var(--shadow);
    position: relative;
  }
  :global([data-card='survey']) .row-card::before {
    content: '';
    position: absolute;
    left: -1px;
    top: 12px;
    bottom: 12px;
    width: 4px;
    background: var(--accent);
    border-radius: 0 3px 3px 0;
  }
  :global([data-card='survey']) .mini {
    background-color: var(--surface2);
    background-image: var(--panel-texture);
    border: 1px dashed var(--line-strong);
  }

  /* Blueprint: title-block drawing frames */
  :global([data-card='drawing']) .row-card {
    background: transparent;
    border: 1px solid var(--line-strong);
    padding: 0;
  }
  :global([data-card='drawing']) .mini {
    border-right: 1px solid var(--line-strong);
    border-radius: 0;
    background: transparent;
    background-image: var(--texture);
  }
  :global([data-card='drawing']) .row-card .body {
    padding: 8px 10px 8px 0;
  }
  :global([data-card='drawing']) .t {
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-weight: 600;
  }
  :global([data-card='drawing']) .tg {
    border-radius: 0;
    border: 1px solid var(--line-strong);
    background: transparent;
  }

  /* Flight Strip: ATC paper strips */
  .strip-card {
    display: grid;
    grid-template-columns: 12px 1.05fr 1.8fr 0.85fr 0.7fr 1.05fr;
    width: 100%;
    min-height: 74px;
    text-align: left;
    padding: 0;
    border: 1px solid #0d0d0d;
    border-radius: 2px;
    background: var(--surface);
    box-shadow: var(--shadow);
    color: var(--text);
    overflow: hidden;
  }
  .cards.strip .strip-card:nth-child(even) {
    background: var(--surface2);
  }
  .bandbar {
    background: var(--band);
  }
  .cell {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 1px;
    padding: 6px 8px;
    border-left: 1px solid rgba(0, 0, 0, 0.28);
    min-width: 0;
  }
  .cell .lbl {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cell .big {
    font-family: var(--font-num);
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
  }
  .cell .sm {
    font-size: 11.5px;
    color: var(--ink-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cell .place {
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (max-width: 480px) {
    .strip-card {
      grid-template-columns: 10px 1fr 1.6fr 0.9fr;
    }
    .strip-card .c4,
    .strip-card .c5 {
      display: none;
    }
  }

  /* Golden Hour: photo-forward cards */
  .photo-card {
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: 0;
    border: 0;
    text-align: left;
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: var(--surface);
    box-shadow: var(--shadow);
  }
  .photo-card .ph {
    position: relative;
    aspect-ratio: 16 / 9;
    background: var(--surface2);
    display: block;
  }
  .photo-card .trk {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--surface2);
  }
  .photo-card .rate {
    position: absolute;
    right: 10px;
    bottom: 10px;
    background: var(--accent);
    color: var(--on-accent);
    border-radius: 999px;
    padding: 2px 10px;
    font-size: 13px;
  }
  .photo-card .body {
    padding: 12px 14px 14px;
  }
  .photo-card .t {
    font-family: var(--font-display);
    font-size: 19px;
    font-weight: 600;
  }
  .photo-card .tg {
    background: var(--surface2);
  }
  :global([data-card='photo']) .cards.photo {
    grid-template-columns: 1fr;
  }
</style>
