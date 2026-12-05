<script lang="ts">
  import Icon from './Icon.svelte';
  import exifr from 'exifr';
  import { current } from '../lib/state.svelte';
  import { runCoverage, viewsFromPhotos, fillGaps } from '../lib/planner';
  import { session, busy } from '../lib/session.svelte';
  import { buildPack, fmtDuration, missionKmz, resumeMission, photoFromExif, matchPhotos, reflyMission, LocalFrame, laplacianVariance, softPhotos, missionStats, fmtMB, type Mission, type GapResult, type PhotoInfo } from '../lib/engine';
  import { saveFilesToFolder, pickPhotoHeads, jpegSharpness, isAndroid } from '../lib/platform';
  import { missionColor } from '../lib/colors';

  let { goto }: { goto: (tab: string) => void } = $props();
  const p = $derived(current());
  const plan = $derived(p && session.planFor === p.id ? session.plan : null);
  const title = $derived(p?.subject?.name || p?.title || 'Mission');
  const pack = $derived(plan && p ? buildPack(plan, title) : null);
  let saved = $state('');
  let savedExtra = $state('');

  // Resume
  let resumeId = $state('');
  let resumeFrom = $state(1);
  const resumeM = $derived(plan?.missions.find((m) => m.id === resumeId) ?? null);

  // Gap check
  let gapId = $state('');
  let gap = $state<GapResult | null>(null);
  let photoCount = $state(0);
  let noGps = $state(0);
  let checkBlur = $state(true);
  let lastPhotos = $state<PhotoInfo[]>([]);
  const realCov = $derived(session.coverage?.fromPhotos && plan && session.coverage.planCreated === plan.createdAt ? session.coverage.result : null);
  async function photoCoverage() {
    if (!plan || !p || !session.obstacles || !lastPhotos.length) return;
    const views = viewsFromPhotos(plan, lastPhotos.filter((x) => !soft.includes(x.name)));
    const st = await busy('Checking what the photos really covered…', () => runCoverage(p, plan, session.obstacles!, [], views, (m) => (session.busy = m)));
    if (st) { session.coverage = st; session.showCoverage = true; }
  }
  function photoGapFlight() {
    if (!plan || !session.obstacles || !session.coverage) return;
    const r = fillGaps(plan, session.obstacles, session.coverage);
    if (!r) return;
    for (const m of r.missions) addExtra({ ...m, id: m.id.replace(/^G/, 'Gr'), name: m.name.replace('Gap fill', 'Re-fly weak spots'), fileName: m.fileName.replace(/^G/, 'Gr') });
  }
  let soft = $state<string[]>([]);
  const gapM = $derived(plan?.missions.find((m) => m.id === gapId) ?? null);
  const photoMissions = $derived(plan?.missions.filter((m) => m.kind === 'photo' && m.id !== 'T0') ?? []);

  const folderName = () => title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-');

  async function save() {
    if (!pack || !p) return;
    const where = await busy('Saving…', () => saveFilesToFolder(pack.files.map((f) => ({ name: f.name, data: f.data })), `${folderName()}_${p.date}`));
    if (where) saved = where;
  }

  function addExtra(m: Mission) {
    session.extra = [...session.extra.filter((x) => x.id !== m.id), m];
  }

  function makeResume() {
    if (!resumeM) return;
    const from = Math.max(1, Math.min(resumeM.wps.length - 1, Math.round(resumeFrom)));
    addExtra(resumeMission(resumeM, from - 1));
  }

  async function checkPhotos() {
    if (!plan || !gapM) return;
    gap = null; soft = [];
    const r = await busy('Reading photo positions…', async () => {
      const heads = await pickPhotoHeads();
      if (!heads) return null;
      const infos: PhotoInfo[] = [];
      let missing = 0;
      for (const h of heads) {
        try {
          const x = await exifr.parse(h.data, { xmp: true, gps: true, tiff: true, exif: true, mergeOutput: true });
          const info = x ? photoFromExif(h.name, x as Record<string, unknown>) : null;
          if (info) infos.push(info); else missing++;
        } catch { missing++; }
      }
      // Sharpness: full-resolution crop from the middle of each JPEG, compared with the flight's median.
      let blurry: string[] = [];
      if (checkBlur) {
        const jpgs = heads.filter((h) => /\.jpe?g$/i.test(h.name));
        const scores: { name: string; score: number }[] = [];
        let i = 0;
        for (const h of jpgs) {
          i++;
          session.busy = `Checking sharpness ${i} of ${jpgs.length}…`;
          try { scores.push({ name: h.name, score: await jpegSharpness(await h.readAll(), laplacianVariance) }); } catch { /* unreadable */ }
        }
        blurry = softPhotos(scores);
      }
      return { infos, missing, total: heads.length, blurry };
    });
    if (!r) return;
    photoCount = r.total; noGps = r.missing; soft = r.blurry; lastPhotos = r.infos;
    // Soft photos count as missing, so their points go into the re-fly mission.
    gap = matchPhotos(gapM, r.infos.filter((x) => !r.blurry.includes(x.name)), new LocalFrame(plan.origin));
  }

  async function saveExtra() {
    if (!plan || !p || !session.extra.length) return;
    const files = session.extra.map((m) => ({ name: m.fileName, data: missionKmz(plan, m) }));
    const where = await busy('Saving…', () => saveFilesToFolder(files, `${folderName()}_${p.date}_extra`));
    if (where) savedExtra = where;
  }
</script>

<div class="page">
  {#if !plan || !pack}
    <div class="pagehead"><h2>Missions</h2></div>
    <div class="panel empty">
      <p>No plan yet. Plan the missions on the Plan page first.</p>
      <button class="primary" onclick={() => goto('plan')}>Go to Plan</button>
    </div>
  {:else}
    <div class="pagehead">
      <h2>{title} — {plan.missions.length} missions</h2>
      <button onclick={() => goto('controller')}>Load onto the controller</button>
      <button class="primary" onclick={save}><Icon name="download" size={16} /> Save mission pack to a folder</button>
    </div>
    <p class="lede">Take-off {plan.takeoff.name ? `(${plan.takeoff.name}) ` : ''}· heights above take-off · height shift {plan.heightOffset >= 0 ? '+' : ''}{plan.heightOffset.toFixed(1)} m · return-home height {plan.options.rthHeight} m</p>
    {#if saved}<div class="warn good">Saved to {saved}. It holds the KMZ files, a Google Earth file, a GPX for CoMaps, a plain-text summary, the processing settings (_processing.txt) and WebODM presets (_webodm-presets.json).</div>{/if}
    <div class="tablewrap"><table>
      <thead><tr><th>Mission</th><th>File</th><th class="n">Points</th><th class="n">Photos</th><th class="n">Card</th><th class="n">Heights</th><th class="n">Time</th><th>Check</th></tr></thead>
      <tbody>
        {#each pack.reports as r}
          <tr>
            <td><span class="dot" style:background={missionColor(r.id)}></span> <b>{r.id}</b> {r.name}</td>
            <td><code>{r.file}</code></td>
            <td class="n">{r.waypoints}</td><td class="n">{r.photos || 'video'}</td>
            <td class="n">{r.photos ? fmtMB(missionStats(plan.missions.find((m) => m.id === r.id)!, plan.options.photoFormat ?? 'jpg').storageMB) : ''}</td>
            <td class="n">{r.hMin === r.hMax ? r.hMin : `${r.hMin}–${r.hMax}`} m</td>
            <td class="n">{fmtDuration(r.timing.duration)}</td>
            <td>{#if r.problems.length}<span class="state bad"><Icon name="alertTriangle" size={15} /> {r.problems.join('; ')}</span>{:else}<span class="state good"><Icon name="circleCheck" size={15} /> OK</span>{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table></div>
    <div class="two">
      <div class="panel">
        <h3>Camera settings to set in DJI Fly</h3>
        <p class="muted small">Mission files cannot store camera settings — set these before pressing start.</p>
        <dl class="cams">{#each plan.missions as m}<dt><span class="dot" style:background={missionColor(m.id)}></span>{m.id}</dt><dd>{m.cameraNote}</dd>{/each}</dl>
      </div>
      {#if plan.warnings.length}
        <div class="panel">
          <h3>Checks</h3>
          <div class="warns">{#each plan.warnings as w}<div class="warn {w.level}">{w.message}{#if w.fix}<div class="small">{w.fix}</div>{/if}</div>{/each}</div>
        </div>
      {/if}
    </div>

    <div class="cards">
      <div class="panel card">
        <h3>Resume after a battery swap</h3>
        <p class="muted small">If a flight stopped part-way, make a copy that starts at the point where it stopped. DJI Fly shows the point number it reached.</p>
        <div class="row wrap end">
          <label>Mission
            <select bind:value={resumeId}>
              <option value="">— choose —</option>
              {#each plan.missions.filter((m) => m.id !== 'T0') as m}<option value={m.id}>{m.id} · {m.wps.length} points</option>{/each}
            </select></label>
          <label>Start at point <input class="num" type="number" min="1" max={resumeM ? resumeM.wps.length - 1 : 1} bind:value={resumeFrom} /></label>
          <button disabled={!resumeM} onclick={makeResume}>Make resume mission</button>
        </div>
        {#if resumeM}<div class="muted small">Point {resumeFrom}: {resumeM.wps[Math.max(0, resumeFrom - 1)]?.tag ?? ''} · {resumeM.wps[Math.max(0, resumeFrom - 1)]?.h ?? ''} m</div>{/if}
      </div>

      <div class="panel card">
        <h3>Photo gap check (after the flight)</h3>
        <p class="muted small">Copy the photos from the drone's card to the PC, then choose that folder. Each planned photo point is matched to a photo taken within 5 m and 25° of it; missing points become a short re-fly mission.</p>
        <div class="row wrap end">
          <label>Mission flown
            <select bind:value={gapId} onchange={() => (gap = null)}>
              <option value="">— choose —</option>
              {#each photoMissions as m}<option value={m.id}>{m.id} · {m.wps.filter((w) => w.act === 'photo').length} photos</option>{/each}
            </select></label>
          <button disabled={!gapM} onclick={checkPhotos}>{isAndroid ? 'Select the photos…' : 'Choose photo folder…'}</button>
          <label class="inline"><input type="checkbox" bind:checked={checkBlur} /> Also check sharpness (slower)</label>
        </div>
        {#if gap && gapM}
          <div class="warn {gap.missing.length ? 'caution' : 'good'}">
            {photoCount} files read{noGps ? ` (${noGps} without position data)` : ''}. {gap.matched} of {gap.planned} planned photos found{soft.length ? `, ${soft.length} soft photo(s) set aside: ${soft.slice(0, 8).join(', ')}${soft.length > 8 ? '…' : ''}` : ''}.
            {#if gap.missing.length}
              Missing: {gap.missing.slice(0, 20).map((g) => g.index + 1).join(', ')}{gap.missing.length > 20 ? '…' : ''}.
              <div><button class="small" onclick={() => { const m = reflyMission(gapM, gap!); if (m) addExtra(m); }}>Make re-fly mission ({gap.missing.length} points)</button></div>
            {:else} Nothing missing.{/if}
            {#if gap.unmatchedPhotos.length}<div class="small">{gap.unmatchedPhotos.length} photos did not match a planned point (other missions, or taken by hand).</div>{/if}
          </div>
        {/if}
        {#if lastPhotos.length && (p?.kind ?? 'subject') === 'subject'}
          <div class="row wrap"><button onclick={photoCoverage}>Coverage from these photos</button>
            <span class="muted small">uses where each photo was really taken (all flights in the folder)</span></div>
          {#if realCov}
            <div class="small">Real coverage: <b>{Math.round(realCov.good * 100)} %</b> seen from 5+ angles, {Math.round(realCov.thin * 100)} % thin, {Math.round(realCov.none * 100)} % not seen ({realCov.views} photos). The map on the Plan page shows it.</div>
            {#each realCov.zones.slice(0, 5) as z}<div class="small">· {z.label} — {z.worst === 'none' ? 'not seen' : 'thin'}</div>{/each}
            {#if realCov.zones.length}<div><button class="small" onclick={photoGapFlight}>Make a re-fly for the weak spots</button></div>{/if}
          {/if}
        {/if}
      </div>
    </div>

    {#if session.extra.length}
      <h3>Extra missions</h3>
      <div class="tablewrap"><table>
        <thead><tr><th>Mission</th><th>File</th><th class="n">Points</th><th></th></tr></thead>
        <tbody>
          {#each session.extra as m}
            <tr><td><b>{m.id}</b> {m.name}</td><td><code>{m.fileName}</code></td><td class="n">{m.wps.length}</td>
              <td class="n"><button class="x" title="Remove" aria-label="Remove {m.id}" onclick={() => (session.extra = session.extra.filter((x) => x.id !== m.id))}><Icon name="x" size={16} /></button></td></tr>
          {/each}
        </tbody>
      </table></div>
      <div class="row"><button onclick={saveExtra}>Save extra missions to a folder</button><button onclick={() => goto('controller')}>Load onto the controller</button></div>
      {#if savedExtra}<div class="warn good">Saved to {savedExtra}.</div>{/if}
    {/if}
  {/if}
</div>

<style>
  .empty { display: grid; justify-items: start; gap: 4px; max-width: 560px; margin-top: 12px; }
  .lede { margin-top: 2px; }
  .state { display: inline-flex; align-items: center; gap: 5px; font-weight: 560; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 12px; margin: 16px 0; align-items: start; }
  .cams { display: grid; grid-template-columns: auto 1fr; gap: 8px 14px; margin: 10px 0 0; font-size: var(--fs-md); }
  .cams dt { font-weight: 650; display: flex; align-items: center; gap: 7px; white-space: nowrap; height: 1.45em; }
  .cams dd { margin: 0; color: var(--ink-2); }
  .warns { display: grid; margin-top: 10px; border: 1px solid var(--line); border-radius: var(--r-lg); overflow: hidden; }
  .warns > .warn { border: 0; border-radius: 0; border-bottom: 1px solid var(--line); }
  .warns > .warn:last-child { border-bottom: 0; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 12px; margin: 4px 0 18px; }
  .card { display: grid; gap: 10px; align-content: start; }
  .card h3 { margin: 0; font-size: 15px; }
  .card p { margin: 0; }
  .card .row > label.inline { flex: none; min-height: var(--ctl-h); flex-wrap: nowrap; }
  td code { white-space: nowrap; }
</style>
