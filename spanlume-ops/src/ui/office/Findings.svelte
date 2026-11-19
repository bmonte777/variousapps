<script lang="ts">
  import { getBlob, putBlob } from '../../lib/db';
  import { t } from '../../lib/i18n';
  import type { Finding, Job, Severity } from '../../lib/models';
  import { fmtNum, SEVERITIES, todayISO, uid } from '../../lib/models';
  import { filesFromList, isTauri, pickFiles, pickFolder } from '../../lib/platform';
  import { settings } from '../../lib/settings.svelte';
  import { byJob, data, remove, save } from '../../lib/store.svelte';
  import { annotatedThumb, boxStats, captureKey, measure, readImageInfo, tsdkAvailable, type Box } from '../../lib/thermal';
  import { toast, ui } from '../../lib/ui.svelte';
  import { SEV_LABEL } from '../../lib/export/gis';
  import Icon from '../common/Icon.svelte';
  import { actByFor, classesFor, office, suggestSeverity } from './session.svelte';

  let { job }: { job: Job } = $props();

  const findings = $derived(byJob(data.findings, job.id).sort((a, b) => a.code.localeCompare(b.code)));
  const shown = $derived(office.images.filter((i) => !office.thermalOnly || i.thermal));
  const image = $derived(office.images.find((i) => i.name === office.selected));
  let imgUrl = $state('');
  let thumbUrls = $state<Record<string, string>>({});
  let mode = $state<'hot' | 'ref'>('hot');
  let hot = $state<Box | null>(null);
  let ref = $state<Box | null>(null);
  let dragStart: { x: number; y: number } | null = null;
  let draft = $state<Finding | null>(null);
  let loading = $state('');

  const lastReading = $derived(byJob(data.readings, job.id).sort((a, b) => b.at - a.at)[0]);
  const eps = $derived(lastReading?.emissivity ?? settings.emissivity);
  const refl = $derived(lastReading?.reflected ?? settings.reflected);
  const hum = $derived(lastReading?.humidity ?? settings.humidity);

  const hotStats = $derived(office.grid && hot && office.gridFor === office.selected ? boxStats(office.grid, hot) : null);
  const refStats = $derived(office.grid && ref && office.gridFor === office.selected ? boxStats(office.grid, ref) : null);
  const suggestion = $derived(draft ? suggestSeverity(job.service, draft.dT) : undefined);

  // image preview URL
  $effect(() => {
    const img = image;
    let url = '';
    let cancelled = false;
    if (img)
      img.file.blobUrl().then((u) => {
        if (cancelled) URL.revokeObjectURL(u);
        else {
          url = u;
          imgUrl = u;
        }
      });
    else imgUrl = '';
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  });
  // finding thumbnails
  $effect(() => {
    for (const f of findings) {
      if (f.thumbId && !thumbUrls[f.thumbId])
        getBlob(f.thumbId).then((b) => {
          if (b) thumbUrls[f.thumbId!] = URL.createObjectURL(b);
        });
    }
  });
  // apply measurements to the draft
  $effect(() => {
    if (!draft || !hotStats) return;
    draft.tMax = round1(hotStats.max);
    if (refStats) {
      draft.tRef = round1(refStats.mean);
      draft.dT = round1(hotStats.max - refStats.mean);
    }
  });
  $effect(() => {
    if (draft && draft.tMax != null && draft.tRef != null && !hotStats) draft.dT = round1(draft.tMax - draft.tRef);
  });

  const round1 = (v: number) => Math.round(v * 10) / 10;

  async function addImages(folder = false) {
    const files = folder ? await pickFolder(['.jpg', '.jpeg']) : await pickFiles(['.jpg', '.jpeg'], true);
    if (!files.length) return;
    loading = t('Reading {n} images…', { n: files.length });
    const infos = [];
    for (const f of files) if (!office.images.some((i) => i.name === f.name)) infos.push(await readImageInfo(f));
    office.images = [...office.images, ...infos].sort((a, b) => a.name.localeCompare(b.name));
    loading = '';
    const th = infos.filter((i) => i.thermal).length;
    toast(t('{n} images opened ({th} thermal).', { n: infos.length, th }));
    if (!office.selected && office.images.length) select(office.images.find((i) => i.thermal)?.name || office.images[0].name);
  }
  async function dropped(e: DragEvent) {
    e.preventDefault();
    if (isTauri) return; // Windows drops arrive through the file dialog buttons
    const list = Array.from(e.dataTransfer?.files || []).filter((f) => /\.jpe?g$/i.test(f.name));
    const infos = [];
    for (const f of filesFromList(list)) infos.push(await readImageInfo(f));
    office.images = [...office.images, ...infos].sort((a, b) => a.name.localeCompare(b.name));
  }

  async function select(name: string) {
    office.selected = name;
    hot = null;
    ref = null;
    office.grid = null;
    office.gridFor = '';
    office.error = '';
    const img = office.images.find((i) => i.name === name);
    if (img?.thermal && tsdkAvailable()) await readTemps();
  }
  async function readTemps() {
    if (!image) return;
    office.reading = true;
    office.error = '';
    try {
      office.grid = await measure(image.file, eps, settings.distance, hum, refl);
      office.gridFor = image.name;
    } catch (e) {
      office.error = (e as Error).message;
    } finally {
      office.reading = false;
    }
  }

  function frac(e: PointerEvent): { x: number; y: number } {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  }
  function down(e: PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStart = frac(e);
  }
  function move(e: PointerEvent) {
    if (!dragStart) return;
    const p = frac(e);
    const b = { x: Math.min(dragStart.x, p.x), y: Math.min(dragStart.y, p.y), w: Math.abs(p.x - dragStart.x), h: Math.abs(p.y - dragStart.y) };
    if (mode === 'hot') hot = b;
    else ref = b;
  }
  function up(e: PointerEvent) {
    if (!dragStart) return;
    const p = frac(e);
    const tiny = Math.abs(p.x - dragStart.x) < 0.01 && Math.abs(p.y - dragStart.y) < 0.01;
    const size = 0.04;
    if (tiny) {
      const b = { x: Math.max(0, p.x - size / 2), y: Math.max(0, p.y - size / 2), w: size, h: size };
      if (mode === 'hot') hot = b;
      else ref = b;
    }
    dragStart = null;
    if (mode === 'hot' && !draft && image) startDraft();
    if (mode === 'hot') mode = 'ref';
  }

  function nextCode(): string {
    const nums = findings.map((f) => Number(f.code.replace(/\D/g, '')) || 0);
    return `F${String(Math.max(0, ...nums) + 1).padStart(2, '0')}`;
  }
  function startDraft() {
    const sev: Severity = 'moderate';
    draft = {
      id: uid('x'),
      jobId: job.id,
      code: nextCode(),
      cls: classesFor(job.service)[0],
      severity: sev,
      location: '',
      lat: image?.lat,
      lng: image?.lng,
      action: '',
      actBy: actByFor(sev, todayISO()),
      thermalImage: image?.thermal ? image.name : undefined,
      visualImage: image ? pairOf(image.name)?.name : undefined,
      notes: '',
    };
    ui.findingId = '';
  }
  function pairOf(name: string) {
    const { key, lens } = captureKey(name);
    if (lens !== 'T') return undefined;
    return office.images.find((i) => i.key === key && !i.thermal && i.name !== name);
  }
  function edit(f: Finding) {
    draft = JSON.parse(JSON.stringify(f));
    ui.findingId = f.id;
    if (f.thermalImage && office.images.some((i) => i.name === f.thermalImage)) {
      void select(f.thermalImage).then(() => {
        hot = f.box || null;
      });
    }
  }
  function setSev(s: Severity) {
    if (!draft) return;
    draft.severity = s;
    draft.actBy = actByFor(s, todayISO());
  }
  async function saveDraft() {
    if (!draft) return;
    const f = draft;
    if (hot && image && f.thermalImage === image.name) f.box = hot;
    const caption = `M5T thermal · ε ${fmtNum(eps, 2)}${f.tMax != null ? ` · ${fmtNum(f.tMax)} °C` : ''}`;
    try {
      if (image && (f.thermalImage === image.name || (!f.thermalImage && !f.thumbId))) {
        const blob = await annotatedThumb(await image.file.blobUrl(), f.box, f.code, f.severity, caption);
        f.thumbId ||= uid('b');
        await putBlob(f.thumbId, blob);
        if (thumbUrls[f.thumbId]) URL.revokeObjectURL(thumbUrls[f.thumbId]);
        thumbUrls[f.thumbId] = URL.createObjectURL(blob);
      }
      const vis = f.visualImage ? office.images.find((i) => i.name === f.visualImage) : undefined;
      if (vis) {
        const vb = await annotatedThumb(await vis.file.blobUrl(), undefined, f.code, f.severity, `M5T visual · ${vis.name}`);
        f.visualThumbId ||= uid('b');
        await putBlob(f.visualThumbId, vb);
      }
    } catch (e) {
      toast((e as Error).message);
    }
    await save('findings', f);
    toast(t('{c} saved.', { c: f.code }));
    draft = null;
    hot = null;
    ref = null;
    mode = 'hot';
    ui.findingId = '';
  }
  async function del(f: Finding) {
    if (!confirm(t('Delete finding {c}?', { c: f.code }))) return;
    await remove('findings', f.id);
    if (draft?.id === f.id) draft = null;
  }
  const boxStyle = (b: Box) => `left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%`;
  const aspect = $derived(image?.width && image?.height ? `${image.width} / ${image.height}` : '5 / 4');
</script>

<div class="three" role="region" aria-label={t('Findings')} ondragover={(e) => e.preventDefault()} ondrop={dropped}>
  <aside class="left sp-scroll">
    <div class="sp-row">
      <button class="sp-btn sp-btn--primary sp-btn--sm" onclick={() => addImages(false)}><Icon name="plus" size={16} />{t('Images')}</button>
      <button class="sp-btn sp-btn--secondary sp-btn--sm" onclick={() => addImages(true)}><Icon name="folder" size={16} />{t('Folder')}</button>
    </div>
    {#if loading}<p class="sp-small sp-muted" style="margin: 0">{loading}</p>{/if}
    <label class="sp-row sp-small" style="gap: 6px"><input type="checkbox" bind:checked={office.thermalOnly} />{t('Thermal only')} · {shown.length}/{office.images.length}</label>
    <div class="imglist">
      {#each shown as im (im.name)}
        <button class="imgrow" class:sel={im.name === office.selected} onclick={() => select(im.name)}>
          <span class={im.thermal ? 'dot th' : 'dot'}></span>
          <span class="sp-mono" style="font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{im.name}</span>
          {#if findings.some((f) => f.thermalImage === im.name)}<span class="sp-mono sp-small" style="margin-left: auto; color: var(--lume-text)">●</span>{/if}
        </button>
      {:else}
        <p class="sp-small sp-muted" style="margin: 0">{t('Open the DJI images of this job (R-JPEG thermal and visual frames). They stay on disk; only findings are saved.')}</p>
      {/each}
    </div>
    <p class="sp-eyebrow" style="margin-top: 8px">{t('Findings')} · {findings.length}</p>
    {#each findings as f (f.id)}
      <div class="frow" class:sel={ui.findingId === f.id}>
        <button class="fbtn" onclick={() => edit(f)}>
          {#if f.thumbId && thumbUrls[f.thumbId]}<img src={thumbUrls[f.thumbId]} alt="" />{:else}<span class="ph sp-iron"></span>{/if}
          <span style="display: flex; flex-direction: column; gap: 4px; min-width: 0">
            <span class="sp-mono" style="font-size: 13px; font-weight: 500">{f.code} · {f.dT != null ? `+${fmtNum(f.dT)} K` : f.cls}</span>
            <span class="sp-pill sp-pill--{f.severity}" style="align-self: flex-start">{SEV_LABEL.en[f.severity]}</span>
          </span>
        </button>
        <button class="sp-btn sp-btn--ghost sp-btn--sm" aria-label={t('Delete')} onclick={() => del(f)}><Icon name="trash" size={16} /></button>
      </div>
    {/each}
  </aside>

  <main class="mid">
    {#if image}
      <div class="sp-row">
        <span class="sp-mono sp-small sp-muted" style="flex-grow: 1">{image.name}{image.width ? ` · ${image.width}×${image.height}` : ''} · ε {fmtNum(eps, 2)} · {t('refl.')} {fmtNum(refl)} °C{image.relAlt != null ? ` · ${Math.round(image.relAlt)} m AGL` : ''}</span>
        <div class="sp-seg" role="group" aria-label={t('Box to draw')}>
          <button aria-pressed={mode === 'hot'} onclick={() => (mode = 'hot')}>{t('Hot spot')}</button>
          <button aria-pressed={mode === 'ref'} onclick={() => (mode = 'ref')}>{t('Reference')}</button>
        </div>
        {#if image.thermal && isTauri}<button class="sp-btn sp-btn--secondary sp-btn--sm" disabled={office.reading} onclick={readTemps}><Icon name="thermo" size={16} />{office.reading ? t('Reading…') : t('Read temperatures')}</button>{/if}
      </div>
      <div class="viewer">
        <div class="frame" style="aspect-ratio: {aspect}">
          {#if imgUrl}<img src={imgUrl} alt={image.name} draggable="false" />{/if}
          <div class="overlay" role="application" aria-label={t('Draw a box on the image')} onpointerdown={down} onpointermove={move} onpointerup={up}>
            {#if hot}<div class="box hot" style={boxStyle(hot)}><span>{hotStats ? `${fmtNum(hotStats.max)} °C` : t('Hot spot')}</span></div>{/if}
            {#if ref}<div class="box ref" style={boxStyle(ref)}><span>{refStats ? `${t('Ref')} ${fmtNum(refStats.mean)} °C` : t('Reference')}</span></div>{/if}
          </div>
        </div>
      </div>
      <p class="sp-small sp-muted" style="margin: 0">
        {#if office.error}<span style="color: var(--sev-critical-text)">{office.error}</span>
        {:else if office.grid && office.gridFor === image.name}{t('Radiometric data loaded ({w}×{h}). Drag a box over the hot spot, then over healthy material for the reference.', { w: office.grid.w, h: office.grid.h })}
        {:else if image.thermal}{isTauri ? t('Set dji_irp.exe in Settings to read temperatures here, or type the values measured in DJI Thermal Analysis Tool 3.') : t('Temperatures: type the values measured in DJI Thermal Analysis Tool 3 (radiometric read-out runs in the Windows app).')}
        {:else}{t('Visual frame. Draw a box to mark the defect.')}{/if}
      </p>
    {:else}
      <div class="sp-empty" style="margin: auto"><Icon name="thermo" size={40} /><p>{t('Open images on the left, pick one, then drag a box over the defect.')}</p></div>
    {/if}
  </main>

  <aside class="right sp-scroll">
    {#if draft}
      <div class="sp-row"><p class="sp-eyebrow" style="flex-grow: 1">{t('Finding')} {draft.code}</p><input class="sp-input sp-mono" style="width: 80px; min-height: 36px" bind:value={draft.code} aria-label={t('Finding ID')} /></div>
      <label class="sp-field"><span class="sp-label">{t('Type')}</span>
        <input class="sp-input" list="classes" bind:value={draft.cls} />
        <datalist id="classes">{#each classesFor(job.service) as c}<option value={c}></option>{/each}</datalist>
      </label>
      <div>
        <span class="sp-label">{t('Severity')}</span>
        <div class="sevs">
          {#each SEVERITIES as s}
            <button class="sp-btn sp-btn--secondary sevbtn" class:on={draft.severity === s} aria-pressed={draft.severity === s} onclick={() => setSev(s)} style={draft.severity === s ? `border: 2px solid var(--sev-${s})` : ''}><Icon name={s} size={18} />{t(SEV_LABEL.en[s])}</button>
          {/each}
        </div>
        {#if suggestion && suggestion !== draft.severity}<button class="sp-btn sp-btn--ghost sp-btn--sm" onclick={() => setSev(suggestion!)}>{t('ΔT band suggests {s}', { s: t(SEV_LABEL.en[suggestion]) })}</button>{/if}
      </div>
      <div class="sp-grid2">
        <label class="sp-field"><span class="sp-label">{t('Max')} °C</span><input class="sp-input sp-mono" type="number" step="0.1" bind:value={draft.tMax} /></label>
        <label class="sp-field"><span class="sp-label">{t('Reference')} °C</span><input class="sp-input sp-mono" type="number" step="0.1" bind:value={draft.tRef} /></label>
        <label class="sp-field"><span class="sp-label">ΔT K</span><input class="sp-input sp-mono" type="number" step="0.1" bind:value={draft.dT} /></label>
        <label class="sp-field"><span class="sp-label">{t('Act by')}</span><input class="sp-input" type="date" bind:value={draft.actBy} /></label>
      </div>
      <label class="sp-field"><span class="sp-label">{t('Location')}</span><input class="sp-input" bind:value={draft.location} placeholder={t('e.g. Row 7 · M22, inverter 2')} /></label>
      <div class="sp-grid2">
        <label class="sp-field"><span class="sp-label">{t('Latitude')}</span><input class="sp-input sp-mono" type="number" step="0.000001" bind:value={draft.lat} /></label>
        <label class="sp-field"><span class="sp-label">{t('Longitude')}</span><input class="sp-input sp-mono" type="number" step="0.000001" bind:value={draft.lng} /></label>
      </div>
      <label class="sp-field"><span class="sp-label">{t('Estimated loss')}</span><input class="sp-input" bind:value={draft.loss} placeholder="96 kWh/yr" /></label>
      <label class="sp-field"><span class="sp-label">{t('Recommended action')} ({job.reportLang.toUpperCase()})</span><textarea class="sp-input" bind:value={draft.action}></textarea></label>
      <label class="sp-field"><span class="sp-label">{t('Notes in the report')}</span><input class="sp-input" bind:value={draft.notes} /></label>
      <p class="sp-small sp-muted" style="margin: 0">{t('Thermal')}: {draft.thermalImage || '—'} · {t('Visual')}: {draft.visualImage || '—'}</p>
      <div class="sp-row" style="justify-content: flex-end">
        <button class="sp-btn sp-btn--secondary" onclick={() => (draft = null)}>{t('Cancel')}</button>
        <button class="sp-btn sp-btn--primary" onclick={saveDraft}>{t('Save finding')}</button>
      </div>
    {:else}
      <p class="sp-eyebrow">{t('Finding')}</p>
      <p class="sp-small sp-muted">{t('Drag a box over a defect to start a finding, or pick one on the left to edit it.')}</p>
      <button class="sp-btn sp-btn--secondary" onclick={startDraft}><Icon name="plus" />{t('New finding')}</button>
    {/if}
  </aside>
</div>

<style>
  .three { flex-grow: 1; min-height: 0; display: flex; }
  .left { width: 270px; flex: none; border-right: 1px solid var(--line); background: var(--surface-sunken); padding: 14px; display: flex; flex-direction: column; gap: 8px; }
  .mid { flex-grow: 1; min-width: 0; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .right { width: 380px; flex: none; border-left: 1px solid var(--line); background: var(--surface-raised); padding: 16px; display: flex; flex-direction: column; gap: 12px; }
  @media (max-width: 1100px) { .three { flex-direction: column; overflow: auto; } .left, .right { width: auto; border: 0; } .mid { min-height: 420px; } }
  .imglist { display: flex; flex-direction: column; gap: 2px; max-height: 38vh; overflow: auto; }
  .imgrow { display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 0 8px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--ink); cursor: pointer; text-align: left; }
  .imgrow.sel { border-color: var(--lume); background: var(--surface-raised); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--line-strong); flex: none; }
  .dot.th { background: var(--thermal); }
  .frow { display: flex; align-items: center; gap: 4px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface-raised); }
  .frow.sel { border: 2px solid var(--lume); }
  .fbtn { flex-grow: 1; display: flex; gap: 10px; align-items: center; padding: 6px; border: 0; background: transparent; color: var(--ink); cursor: pointer; text-align: left; min-width: 0; }
  .fbtn img, .fbtn .ph { width: 56px; height: 45px; object-fit: cover; border-radius: 5px; flex: none; }
  .viewer { flex-grow: 1; min-height: 0; display: grid; place-items: center; background: #1E0A4A; border-radius: var(--radius-lg); overflow: hidden; }
  .frame { position: relative; max-width: 100%; max-height: 100%; width: 100%; }
  .frame img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; user-select: none; }
  .overlay { position: absolute; inset: 0; cursor: crosshair; touch-action: none; }
  .box { position: absolute; border: 2px solid #fff; box-shadow: 0 0 0 2px #E8590C; }
  .box.ref { box-shadow: 0 0 0 2px #27B5C9; border-style: dashed; }
  .box span { position: absolute; left: calc(100% + 6px); top: -2px; white-space: nowrap; font: 500 12px/1 var(--font-mono); padding: 4px 6px; border-radius: 4px; background: rgba(11, 20, 28, 0.82); color: #f6f3ee; }
  .sp-seg { display: inline-flex; border: 1px solid var(--line-strong); border-radius: var(--radius-md); overflow: hidden; }
  .sp-seg button { min-height: 36px; padding: 0 12px; border: 0; background: var(--surface-raised); color: var(--ink); font: 600 13px/1 var(--font-sans); cursor: pointer; }
  .sp-seg button + button { border-left: 1px solid var(--line-strong); }
  .sp-seg button[aria-pressed='true'] { background: var(--ink); color: var(--surface); }
  .sevs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .sevbtn { justify-content: flex-start; }
</style>
