<script lang="ts">
  import { data, loadTrack } from '../../lib/data.svelte';
  import { exportCsv, exportGpx, exportKml, exportPdf } from '../../lib/export';
  import { compass, fmtDate, fmtDist, fmtDur, fmtHeight, fmtSpeed, fmtTemp, fmtTime, heightUnit, heightVal, speedUnit, speedVal } from '../../lib/geo';
  import { refetchWeather } from '../../lib/importer.svelte';
  import { indexAt, mapCtl } from '../../lib/map';
  import { addMediaToFlight, MEDIA_EXT, shiftSource } from '../../lib/media';
  import { SOURCE_LABEL, type CheckRun, type Flight, type Media, type MediaSource, type Track } from '../../lib/models';
  import { pickFiles } from '../../lib/platform';
  import { patchSettings, settings } from '../../lib/settings.svelte';
  import { ui } from '../../lib/ui.svelte';
  import HeightStrip from '../HeightStrip.svelte';
  import Icon from '../Icon.svelte';
  import Tape from '../Tape.svelte';
  import Thumb from '../Thumb.svelte';

  let { id }: { id: string } = $props();

  const f = $derived(data.get<Flight>(id));
  let track = $state<Track | null>(null);
  let loading = $state(true);
  let speed = $state(4);
  let stripCanvas = $state<HTMLCanvasElement>();
  let busy = $state('');
  let source = $state<MediaSource | 'auto'>('auto');
  let tagText = $state('');
  let showEvents = $state(false);

  $effect(() => {
    const fl = data.get<Flight>(id);
    track = null;
    loading = true;
    ui.replayT = 0;
    ui.focusMedia = null;
    if (!fl) return;
    loadTrack(fl).then((t) => {
      if (fl.id !== id) return;
      track = t;
      loading = false;
      if (t?.t.length) ui.replayT = t.t[Math.max(0, t.motor.indexOf(1))];
    });
  });

  // replay loop
  $effect(() => {
    if (!ui.playing || !track) return;
    let last = performance.now();
    let raf = 0;
    const end = track.t[track.t.length - 1];
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const next = ui.replayT + dt * speed;
      if (next >= end) {
        ui.replayT = end;
        ui.playing = false;
        return;
      }
      ui.replayT = next;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  const idx = $derived(track ? indexAt(track, ui.replayT) : -1);
  const cur = $derived(
    track && idx >= 0
      ? { h: track.h[idx], spd: track.spd[idx], dist: track.dist[idx], pct: track.pct[idx], volt: track.volt[idx], vs: track.vs[idx], t: track.t[idx] }
      : null,
  );
  const media = $derived(f ? data.mediaFor(f.id) : []);
  const sources = $derived([...new Set(media.map((m) => m.source))]);
  const pack = $derived(f ? data.batteryBySn(f.battery.sn) : undefined);
  const run = $derived(f?.checkrunId ? data.get<CheckRun>(f.checkrunId) : undefined);
  const looseRuns = $derived(data.checkruns.filter((r) => !r.flightId).slice(0, 5));
  const near = $derived.by(() => {
    if (!ui.mapPick || !media.length) return [] as Media[];
    return media.filter((m) => m.trackT != null && Math.abs(m.trackT - ui.mapPick!.t) <= 12);
  });
  const focused = $derived(ui.focusMedia ? media.find((m) => m.id === ui.focusMedia) : undefined);
  const elapsed = $derived(track && cur ? cur.t - track.t[0] : 0);

  async function save(patch: Partial<Flight>) {
    if (!f) return;
    await data.save({ ...f, ...patch });
  }
  function addTag(t: string) {
    const v = t.trim();
    if (!v || !f || f.tags.includes(v)) return;
    save({ tags: [...f.tags, v] });
    tagText = '';
  }

  async function addMedia() {
    if (!f) return;
    const files = await pickFiles(MEDIA_EXT, true);
    if (!files.length) return;
    busy = 'Reading media…';
    try {
      const r = await addMediaToFlight(f, files, source, (m) => (busy = m));
      ui.say(`${r.added} added${r.skipped ? `, ${r.skipped} already here` : ''}${r.outside ? `, ${r.outside} not from this outing` : ''}${r.offsetMin != null ? ` · camera clock UTC${r.offsetMin >= 0 ? '+' : ''}${r.offsetMin / 60}` : ''}`, 'ok');
    } catch (e) {
      ui.say((e as Error).message, 'error');
    }
    busy = '';
  }

  function pickMedia(m: Media) {
    ui.focusMedia = m.id;
    if (m.trackT != null) ui.replayT = m.trackT;
    if (m.lat != null) mapCtl.flyTo(m.lat, m.lng!, 17);
  }

  async function doExport(kind: 'gpx' | 'kml' | 'csv' | 'pdf') {
    if (!f) return;
    busy = 'Exporting…';
    try {
      let where = '';
      if (kind === 'gpx') where = await exportGpx(f);
      else if (kind === 'kml') where = await exportKml(f);
      else if (kind === 'csv') where = await exportCsv(f);
      else {
        const img = await mapCtl.snapshot();
        where = await exportPdf(f, img, stripCanvas?.toDataURL('image/png') || null);
      }
      ui.say(`Saved to ${where}`, 'ok');
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') ui.say((e as Error).message, 'error');
    }
    busy = '';
  }

  async function remove() {
    if (!f || !confirm('Delete this flight from the logbook on all devices? Re-importing the log brings it back.')) return;
    for (const m of media) await data.remove(m.id);
    await data.remove(f.id);
    ui.back();
  }
</script>

{#if f}
  <div class="head">
    <button class="icon-btn" onclick={() => ui.back()} aria-label="Back"><Icon name="back" /></button>
    <div class="grow">
      <h2 class="ttl">{f.place || 'Flight'}</h2>
      <div class="muted sub">{fmtDate(f.startTime, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · take-off {fmtTime(f.startTime)}</div>
    </div>
  </div>

  <!-- replay -->
  <div class="replay card">
    {#if loading}
      <div class="muted">Loading track…</div>
    {:else if !track}
      <div class="muted">The track is not on this device yet. It downloads during sync.</div>
    {:else}
      {#if ui.theme.tapes && cur}
        <div class="tapes">
          <Tape value={heightVal(cur.h)} unit={heightUnit()} label="Alt AGL" step={10} span={50} side="left" />
          <div class="mid">
            <div class="clock num">{fmtDur(elapsed)}</div>
            <div class="mini num"><span>VS</span>{cur.vs > 0 ? '▲' : cur.vs < 0 ? '▼' : ''}{Math.abs(cur.vs).toFixed(1)} m/s</div>
            <div class="mini num"><span>DIST</span>{fmtDist(cur.dist)}</div>
            <div class="mini num"><span>BATT</span>{cur.pct}% · {cur.volt.toFixed(1)} V</div>
          </div>
          <Tape value={speedVal(cur.spd)} unit={speedUnit()} label="Speed" step={10} span={40} side="right" />
        </div>
      {:else if cur}
        <div class="live">
          <div><span class="label">Time</span><b class="num">{fmtDur(elapsed)}</b></div>
          <div><span class="label">Height</span><b class="num">{fmtHeight(cur.h)}</b></div>
          <div><span class="label">Speed</span><b class="num">{fmtSpeed(cur.spd)}</b></div>
          <div><span class="label">From home</span><b class="num">{fmtDist(cur.dist)}</b></div>
          <div><span class="label">Battery</span><b class="num">{cur.pct}%</b></div>
        </div>
      {/if}
      <HeightStrip {track} {media} colorBy={settings.colorBy} onscrub={(t) => (ui.replayT = t)} bind:canvasEl={stripCanvas} />
      <div class="controls">
        <button class="btn primary play" onclick={() => (ui.playing = !ui.playing)} aria-label={ui.playing ? 'Pause' : 'Play'}>
          <Icon name={ui.playing ? 'pause' : 'play'} size={20} fill />
        </button>
        <input
          type="range"
          min={track.t[0]}
          max={track.t[track.t.length - 1]}
          step="0.5"
          value={ui.replayT}
          oninput={(e) => (ui.replayT = +(e.currentTarget as HTMLInputElement).value)}
          aria-label="Replay position"
        />
        <select class="input spd" bind:value={speed} aria-label="Replay speed">
          {#each [1, 2, 4, 8, 16, 32] as s (s)}<option value={s}>{s}×</option>{/each}
        </select>
      </div>
      <div class="row wrap colorby">
        <span class="label">Track colour</span>
        <div class="seg">
          <button class:on={settings.colorBy === 'height'} onclick={() => patchSettings({ colorBy: 'height' })}>Height</button>
          <button class:on={settings.colorBy === 'speed'} onclick={() => patchSettings({ colorBy: 'speed' })}>Speed</button>
        </div>
      </div>
    {/if}
  </div>

  {#if ui.mapPick}
    <div class="card pick">
      <div class="row">
        <Icon name="pin" size={18} />
        <b class="grow">At {fmtDur(ui.mapPick.t - (track?.t[0] || 0))} into the flight</b>
        <button class="icon-btn" onclick={() => { ui.mapPick = null; mapCtl.setPick(null); }} aria-label="Close"><Icon name="close" size={18} /></button>
      </div>
      {#if near.length}
        <div class="mgrid">
          {#each near as m (m.id)}
            <button class="mt" onclick={() => pickMedia(m)}><Thumb path={m.thumbPath} alt={m.fileName} />{#if m.type === 'video'}<span class="vbadge"><Icon name="video" size={14} /></span>{/if}</button>
          {/each}
        </div>
      {:else}
        <div class="muted">Nothing shot within 12 s of this point.</div>
      {/if}
    </div>
  {/if}

  <!-- stats -->
  <div class="section">
    <span class="label">Flight</span>
    <div class="grid2 stats">
      <div class="stat"><div class="k">Flight time</div><div class="v">{fmtDur(f.durationS)}</div></div>
      <div class="stat"><div class="k">Distance flown</div><div class="v">{fmtDist(f.distanceM, 2)}</div></div>
      <div class="stat"><div class="k">Max altitude</div><div class="v">{fmtHeight(f.maxHeightM)}</div><div class="muted xs">{fmtHeight(f.maxAltitudeM)} above sea level</div></div>
      <div class="stat"><div class="k">Max from home</div><div class="v">{fmtDist(f.maxDistHomeM, 2)}</div></div>
      <div class="stat"><div class="k">Top speed</div><div class="v">{fmtSpeed(f.maxSpeedMs)}</div></div>
      <div class="stat"><div class="k">Photos · video</div><div class="v">{f.photoCount} · {f.videoS ? fmtDur(f.videoS) : '—'}</div></div>
    </div>
    <div class="kv">
      <div><span class="muted">Take-off</span><span>{f.place || '—'}{f.placeSource === 'log' ? ' (from log)' : ''}</span></div>
      <div><span class="muted">Coordinates</span><span class="num">{f.takeoff.lat.toFixed(5)}, {f.takeoff.lng.toFixed(5)}</span></div>
      <div><span class="muted">Aircraft</span><span>{f.aircraftName || f.product}{f.aircraftSn ? ` · ${f.aircraftSn}` : ''}</span></div>
      <div><span class="muted">Log</span><span class="num small">{f.fileName} · v{f.logVersion}{f.appVersion ? ` · DJI Fly ${f.appVersion}` : ''}</span></div>
    </div>
  </div>

  <!-- battery -->
  <div class="section">
    <span class="label">Battery</span>
    <button class="item" onclick={() => pack && ui.go('battery', pack.id)}>
      <Icon name="battery" />
      <span class="grow"><span class="t">{pack?.name || 'Battery'}</span><br /><span class="s num">{f.battery.sn || 'Serial not in log'}</span></span>
      <span class="num big">{f.battery.startPct}% → {f.battery.endPct}%</span>
    </button>
    <div class="grid3 stats" style="margin-top:8px">
      <div class="stat"><div class="k">Lowest voltage</div><div class="v">{f.battery.minV ? f.battery.minV.toFixed(2) + ' V' : '—'}</div></div>
      <div class="stat"><div class="k">Lowest cell</div><div class="v">{f.battery.minCellV ? f.battery.minCellV.toFixed(2) + ' V' : '—'}</div></div>
      <div class="stat"><div class="k">Largest cell gap</div><div class="v">{f.battery.cellsEstimated ? '—' : Math.round(f.battery.maxCellDev * 1000) + ' mV'}</div></div>
      <div class="stat"><div class="k">Sag under load</div><div class="v">{f.battery.sagV ? f.battery.sagV.toFixed(2) + ' V' : '—'}</div></div>
      <div class="stat"><div class="k">Temperature</div><div class="v">{f.battery.tempMax ? `${Math.round(f.battery.tempMin)}–${Math.round(f.battery.tempMax)}°` : '—'}</div></div>
      <div class="stat"><div class="k">Pack cycles</div><div class="v">{f.battery.cycles ?? '—'}</div></div>
    </div>
    {#if f.battery.cellsEstimated}<div class="muted xs" style="margin-top:6px">This log has no per-cell voltages, so the cell gap cannot be measured.</div>{/if}
  </div>

  <!-- weather -->
  <div class="section">
    <div class="row"><span class="label grow">Weather at take-off</span>
      <button class="btn small ghost" onclick={async () => { try { await refetchWeather(f); ui.say('Weather updated', 'ok'); } catch (e) { ui.say((e as Error).message, 'error'); } }}><Icon name="sync" size={16} /> Refresh</button>
    </div>
    {#if f.weather}
      <div class="grid2 stats">
        <div class="stat"><div class="k"><Icon name="wind" size={14} /> Wind</div><div class="v">{Math.round(f.weather.windKmh)} km/h {compass(f.weather.windDir)}</div></div>
        <div class="stat"><div class="k">Gusts</div><div class="v">{Math.round(f.weather.gustKmh)} km/h</div></div>
        <div class="stat"><div class="k"><Icon name="temp" size={14} /> Temperature</div><div class="v">{fmtTemp(f.weather.tempC)}</div></div>
        <div class="stat"><div class="k"><Icon name="cloud" size={14} /> Cloud</div><div class="v">{Math.round(f.weather.cloudPct)}%</div></div>
      </div>
      <div class="muted xs" style="margin-top:6px">Open-Meteo {f.weather.source === 'archive' ? 'historical archive' : 'recent hours'}, {new Date(f.weather.hourUtc).toUTCString().slice(17, 22)} UTC.</div>
    {:else}
      <div class="muted">Fills in automatically the next time the device is online.</div>
    {/if}
  </div>

  <!-- media -->
  <div class="section">
    <div class="row"><span class="label grow">Media · {media.length}</span></div>
    {#if focused}
      <div class="focus card">
        <div class="fimg"><Thumb path={focused.thumbPath} alt={focused.fileName} /></div>
        <div class="stack" style="gap:4px">
          <b class="small">{focused.fileName}</b>
          <span class="muted xs">{SOURCE_LABEL[focused.source]} · {fmtTime(focused.takenAt)}{focused.trackT != null && track ? ` · ${fmtDur(focused.trackT - track.t[0])} into flight` : ' · outside the flight'}</span>
          {#if focused.altM != null}<span class="muted xs">Height {fmtHeight(focused.altM)}</span>{/if}
          <button class="btn small" onclick={() => (ui.focusMedia = null)}>Close</button>
        </div>
      </div>
    {/if}
    {#if media.length}
      <div class="mgrid">
        {#each media as m (m.id)}
          <button class="mt" class:sel={ui.focusMedia === m.id} onclick={() => pickMedia(m)} title={m.fileName}>
            <Thumb path={m.thumbPath} alt={m.fileName} />
            {#if m.type === 'video'}<span class="vbadge"><Icon name="video" size={14} /></span>{/if}
            {#if m.source !== 'drone'}<span class="sbadge">{m.source === 'a7rv' ? 'A7R V' : m.source === 'x5' ? 'X5' : 'CAM'}</span>{/if}
          </button>
        {/each}
      </div>
    {/if}
    <div class="row wrap" style="margin-top:10px">
      <select class="input" style="width:auto" bind:value={source} aria-label="Camera">
        <option value="auto">Detect camera</option>
        <option value="drone">Mavic 4 Pro</option>
        <option value="a7rv">Sony A7R V</option>
        <option value="x5">Insta360 X5</option>
        <option value="other">Other camera</option>
      </select>
      <button class="btn" onclick={addMedia} disabled={!!busy}><Icon name="image" size={18} /> Add photos / videos</button>
    </div>
    <div class="muted xs" style="margin-top:6px">Drone photos use EXIF time and GPS; videos use their .SRT files (pick them together). Other cameras match by time.</div>
    {#if sources.length}
      <div class="shift">
        {#each sources as s (s)}
          <div class="row">
            <span class="grow small">{SOURCE_LABEL[s]} clock</span>
            <button class="btn small" onclick={() => shiftSource(f, s, -60)}>−1 h</button>
            <button class="btn small" onclick={() => shiftSource(f, s, -1)}>−1 m</button>
            <button class="btn small" onclick={() => shiftSource(f, s, 1)}>+1 m</button>
            <button class="btn small" onclick={() => shiftSource(f, s, 60)}>+1 h</button>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <!-- notes -->
  <div class="section">
    <span class="label">Tags · notes · rating</span>
    <div class="stars" role="radiogroup" aria-label="Rating">
      {#each [1, 2, 3, 4, 5] as n (n)}
        <button class="star" class:on={f.rating >= n} onclick={() => save({ rating: f.rating === n ? 0 : n })} aria-label="{n} stars"><Icon name="star" size={26} fill={f.rating >= n} /></button>
      {/each}
    </div>
    <div class="row wrap tags">
      {#each f.tags as t (t)}
        <span class="chip"><span class="dot" style="background:{data.tagColor(t) || 'var(--accent2)'}"></span>{t}<button class="x" onclick={() => save({ tags: f.tags.filter((x) => x !== t) })} aria-label="Remove {t}">×</button></span>
      {/each}
    </div>
    <form class="row" onsubmit={(e) => { e.preventDefault(); addTag(tagText); }}>
      <input class="input" list="taglist" placeholder="Add a tag, e.g. Segovia eclipse" bind:value={tagText} />
      <datalist id="taglist">{#each [...new Set(data.flights.flatMap((x) => x.tags))] as t (t)}<option value={t}></option>{/each}</datalist>
      <button class="btn" type="submit"><Icon name="plus" size={18} /></button>
    </form>
    <textarea class="input" style="margin-top:8px" placeholder="Notes" value={f.notes} onchange={(e) => save({ notes: (e.currentTarget as HTMLTextAreaElement).value })}></textarea>
    <input class="input" style="margin-top:8px" placeholder="Take-off place name" value={f.place} onchange={(e) => save({ place: (e.currentTarget as HTMLInputElement).value, placeSource: 'manual' })} />
  </div>

  <!-- checklist -->
  <div class="section">
    <span class="label">Pre-flight checklist</span>
    {#if run}
      <div class="item">
        <Icon name="check" />
        <span class="grow"><span class="t">{run.name}</span><br /><span class="s">{run.ticks.filter((t) => t.done).length} of {run.ticks.length} ticked · {fmtTime(run.startedAt)}</span></span>
      </div>
      <details class="ticks"><summary class="muted small">Show items</summary>
        {#each run.ticks as t (t.id)}<div class="small" class:muted={!t.done}>{t.done ? '✓' : '○'} {t.text}</div>{/each}
      </details>
    {:else}
      <div class="row wrap">
        {#each looseRuns as r (r.id)}
          <button class="btn small" onclick={async () => { await data.saveMany([{ ...r, flightId: f.id }, { ...f, checkrunId: r.id }]); }}>Attach {fmtDate(r.startedAt, { day: 'numeric', month: 'short' })} {fmtTime(r.startedAt)}</button>
        {/each}
        <button class="btn small" onclick={() => ui.go('checklist')}><Icon name="list" size={16} /> Checklists</button>
      </div>
    {/if}
  </div>

  {#if track?.events.length}
    <div class="section">
      <button class="btn small ghost" onclick={() => (showEvents = !showEvents)}><Icon name="alert" size={16} /> {track.events.length} messages from DJI Fly</button>
      {#if showEvents}
        <div class="events">
          {#each track.events as ev, i (i)}
            <button class="ev" class:warn={ev.level === 'warn'} onclick={() => (ui.replayT = ev.t)}><span class="num">{fmtDur(ev.t - track.t[0])}</span> {ev.text}</button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}

  <!-- export -->
  <div class="section">
    <span class="label">Export</span>
    <div class="row wrap">
      <button class="btn" onclick={() => doExport('gpx')}><Icon name="route" size={18} /> GPX</button>
      <button class="btn" onclick={() => doExport('kml')}><Icon name="layers" size={18} /> KML</button>
      <button class="btn" onclick={() => doExport('csv')}><Icon name="file" size={18} /> CSV</button>
      <button class="btn primary" onclick={() => doExport('pdf')}><Icon name="download" size={18} /> PDF summary</button>
    </div>
    <div class="muted xs" style="margin-top:6px">KML opens in QGIS, Planit Earth and Google Earth (3D path with altitude).</div>
    {#if f.warnings.length}<div class="muted xs" style="margin-top:6px">{f.warnings.join(' ')}</div>{/if}
    <div class="divider"></div>
    <button class="btn danger small" onclick={remove}><Icon name="trash" size={16} /> Delete flight</button>
  </div>

  {#if busy}<div class="busy">{busy}</div>{/if}
{:else}
  <div class="empty">Flight not found.</div>
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 2px 0 12px -8px;
  }
  .ttl {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sub {
    font-size: 13.5px;
  }
  .replay {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  :global([data-theme='strip']) .replay {
    background: var(--surface2);
  }
  .tapes {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    justify-content: space-between;
  }
  .tapes .mid {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: center;
    padding-top: 22px;
  }
  .clock {
    font-size: 30px;
    color: var(--accent2);
  }
  .mini {
    font-size: 13px;
    display: flex;
    gap: 6px;
  }
  .mini span {
    color: var(--muted);
    font-size: 11px;
    letter-spacing: 0.08em;
  }
  .live {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(88px, 1fr));
    gap: 6px;
  }
  .live > div {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .live b {
    font-size: 16px;
    white-space: nowrap;
  }
  .live .label {
    font-size: 10.5px;
  }
  .controls {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .play {
    padding: 0;
    width: 48px;
    height: 48px;
    flex-shrink: 0;
  }
  .spd {
    width: 76px;
    flex-shrink: 0;
  }
  .colorby {
    justify-content: space-between;
  }
  .pick {
    margin-top: 10px;
  }
  .stats .v {
    font-size: 19px;
  }
  .xs {
    font-size: 12px;
  }
  .small {
    font-size: 13.5px;
  }
  .big {
    font-size: 16px;
    font-weight: 700;
  }
  .kv {
    margin-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
  }
  .kv > div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .kv > div > span:last-child {
    text-align: right;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .mgrid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 6px;
    margin-top: 8px;
  }
  :global([data-card='photo']) .mgrid {
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  }
  .mt {
    position: relative;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface2);
  }
  .mt.sel {
    outline: 3px solid var(--accent);
    outline-offset: 1px;
  }
  .vbadge,
  .sbadge {
    position: absolute;
    left: 4px;
    bottom: 4px;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    border-radius: 4px;
    padding: 1px 4px;
    font-size: 10px;
    font-weight: 700;
    display: inline-flex;
  }
  .sbadge {
    left: auto;
    right: 4px;
  }
  .focus {
    display: grid;
    grid-template-columns: 140px 1fr;
    gap: 10px;
    margin-top: 8px;
  }
  .fimg {
    aspect-ratio: 4/3;
    border-radius: var(--radius);
    overflow: hidden;
  }
  .shift {
    margin-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .stars {
    display: flex;
    gap: 2px;
    margin-bottom: 8px;
  }
  .star {
    border: 0;
    background: transparent;
    color: var(--line-strong);
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
  }
  .star.on {
    color: var(--accent);
  }
  .tags {
    margin-bottom: 8px;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .x {
    border: 0;
    background: transparent;
    font-size: 18px;
    line-height: 1;
    padding: 0 0 0 4px;
    min-height: 28px;
  }
  .ticks {
    margin-top: 6px;
  }
  .events {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 6px;
    max-height: 260px;
    overflow: auto;
  }
  .ev {
    text-align: left;
    border: 0;
    background: var(--surface2);
    border-radius: var(--radius);
    padding: 6px 8px;
    font-size: 13px;
  }
  .ev.warn {
    color: var(--danger);
  }
  .busy {
    position: sticky;
    bottom: 0;
    padding: 10px;
    background: var(--accent);
    color: var(--on-accent);
    border-radius: var(--radius);
    text-align: center;
    font-weight: 700;
  }
</style>
