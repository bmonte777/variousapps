<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Icon from './Icon.svelte';
  import VideoExportSheet from './VideoExportSheet.svelte';
  import { readDoc, writeDoc, frameToCapture, type CaptureEntry } from '../lib/native';
  import { cleanCrop, emptyVideoDoc, formatTime, isEmptyVideoDoc, keptRange, parseVideoDoc, type VideoDoc, type VRect } from '../lib/video/vdoc';
  import { idDate } from '../lib/settings.svelte';
  import { platform } from '../lib/platform';
  import { toast, errText, refreshLibrary, openEntry } from '../lib/ui.svelte';

  let { entry, onClose }: { entry: CaptureEntry; onClose: () => void } = $props();

  const ASPECTS: { id: string; label: string; r: number | null }[] = [
    { id: 'free', label: 'Free', r: null },
    { id: '1:1', label: '1:1', r: 1 },
    { id: '4:3', label: '4:3', r: 4 / 3 },
    { id: '16:9', label: '16:9', r: 16 / 9 },
    { id: '9:16', label: '9:16', r: 9 / 16 },
  ];

  // ---------------------------------------------------------------- state
  let doc = $state<VideoDoc>(emptyVideoDoc());
  let video = $state<HTMLVideoElement>();
  let ready = $state(false);
  let failed = $state('');
  // The editor is rebuilt for each video, so the starting values are read once.
  let vw = $state(untrack(() => entry.width || 0));
  let vh = $state(untrack(() => entry.height || 0));
  let duration = $state(untrack(() => entry.duration || 0));
  let cur = $state(0);
  let playing = $state(false);
  let cropMode = $state(false);
  let cropDraft = $state<VRect | null>(null);
  let aspect = $state('free');
  let exportOpen = $state(false);
  let savingFrame = $state(false);

  let history: string[] = [];
  let hIndex = $state(0);
  let hLen = $state(1);

  const kept = $derived(keptRange(doc, duration));
  const keptLen = $derived(Math.max(0, kept[1] - kept[0]));
  const title = $derived(idDate(entry.id).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
  const shownCrop = $derived(cleanCrop(doc.crop, vw, vh));
  const outSize = $derived(shownCrop ? `${shownCrop.w} × ${shownCrop.h}` : `${vw} × ${vh}`);

  // ---------------------------------------------------------------- loading
  onMount(() => {
    let alive = true;
    readDoc(entry.id)
      .then((t) => {
        if (!alive) return;
        doc = parseVideoDoc(t);
        history = [JSON.stringify(doc)];
      })
      .catch(() => (history = [JSON.stringify(doc)]));
    const k = (e: KeyboardEvent) => key(e);
    window.addEventListener('keydown', k);
    return () => {
      alive = false;
      window.removeEventListener('keydown', k);
      cancelAnimationFrame(raf);
      flushSave();
    };
  });

  function onMeta() {
    if (!video) return;
    vw = video.videoWidth || vw;
    vh = video.videoHeight || vh;
    if (!(duration > 0) && isFinite(video.duration)) duration = video.duration;
    ready = true;
    video.muted = doc.mute;
    if (doc.trim) video.currentTime = kept[0];
  }

  function onError() {
    failed = 'This video could not be played here. It can still be exported.';
  }

  // ---------------------------------------------------------------- history / saving
  function commit() {
    const s = JSON.stringify(doc);
    if (s === history[hIndex]) return;
    history = history.slice(0, hIndex + 1);
    history.push(s);
    hIndex = history.length - 1;
    hLen = history.length;
    scheduleSave();
  }

  function restore(i: number) {
    doc = JSON.parse(history[i]);
    hIndex = i;
    if (video) video.muted = doc.mute;
    scheduleSave();
  }
  const undo = () => hIndex > 0 && restore(hIndex - 1);
  const redo = () => hIndex < hLen - 1 && restore(hIndex + 1);

  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  function scheduleSave() {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 400);
  }
  async function saveNow() {
    if (!dirty) return;
    dirty = false;
    try {
      const d = $state.snapshot(doc) as VideoDoc;
      await writeDoc(entry.id, isEmptyVideoDoc(d) ? null : JSON.stringify(d));
    } catch (e) {
      toast(`Edits not saved: ${errText(e)}`, 'error');
    }
  }
  function flushSave() {
    clearTimeout(saveTimer);
    saveNow().then(() => refreshLibrary());
  }

  // ---------------------------------------------------------------- playback
  let raf = 0;
  function loop() {
    if (!video) return;
    cur = video.currentTime;
    if (playing && cur >= kept[1] - 0.02) {
      video.pause();
      video.currentTime = kept[0];
      cur = kept[0];
      playing = false;
      return;
    }
    if (playing) raf = requestAnimationFrame(loop);
  }

  async function togglePlay() {
    if (!video || cropMode) return;
    if (playing) {
      video.pause();
      playing = false;
      return;
    }
    if (video.currentTime < kept[0] || video.currentTime >= kept[1] - 0.05) video.currentTime = kept[0];
    try {
      await video.play();
      playing = true;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    } catch (e) {
      toast(`Could not play: ${errText(e)}`, 'error');
    }
  }

  function seek(t: number) {
    if (!video) return;
    const v = Math.max(0, Math.min(duration || 0, t));
    video.currentTime = v;
    cur = v;
  }

  function setStart() {
    const b = kept[1];
    const a = Math.min(cur, b - 0.3);
    doc.trim = [Math.max(0, a), b];
    commit();
  }

  function setEnd() {
    const a = kept[0];
    const b = Math.max(cur, a + 0.3);
    doc.trim = [a, Math.min(duration, b)];
    commit();
  }

  function resetTrim() {
    doc.trim = null;
    commit();
  }

  function toggleMute() {
    doc.mute = !doc.mute;
    if (video) video.muted = doc.mute;
    commit();
  }

  // ---------------------------------------------------------------- stage geometry
  let stageW = $state(0);
  let stageH = $state(0);
  const view = $derived<VRect>(cropMode || !shownCrop ? { x: 0, y: 0, w: vw || 16, h: vh || 9 } : shownCrop);
  const fit = $derived.by(() => {
    const pad = platform === 'android' ? 12 : 28;
    const k = Math.max(0.01, Math.min((stageW - pad * 2) / view.w, (stageH - pad * 2) / view.h));
    const w = view.w * k;
    const h = view.h * k;
    return { k, w, h, left: (stageW - w) / 2, top: (stageH - h) / 2 };
  });

  // ---------------------------------------------------------------- crop
  function enterCrop() {
    if (playing) togglePlay();
    cropDraft = shownCrop ? { ...shownCrop } : { x: 0, y: 0, w: vw, h: vh };
    aspect = 'free';
    cropMode = true;
  }

  function applyCrop() {
    doc.crop = cropDraft ? cleanCrop(cropDraft, vw, vh) : null;
    cropMode = false;
    cropDraft = null;
    commit();
  }

  function resetCrop() {
    cropDraft = { x: 0, y: 0, w: vw, h: vh };
    aspect = 'free';
  }

  function setAspect(id: string) {
    aspect = id;
    const r = ASPECTS.find((a) => a.id === id)?.r;
    if (!r || !cropDraft) return;
    const c = cropDraft;
    let w = c.w;
    let h = w / r;
    if (h > c.h) {
      h = c.h;
      w = h * r;
    }
    cropDraft = { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
  }

  let drag: null | { mode: string; ox: number; oy: number; c: VRect } = null;

  function cropPoint(e: PointerEvent) {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: (e.clientX - b.left) / fit.k, y: (e.clientY - b.top) / fit.k };
  }

  function cropHandle(c: VRect, x: number, y: number, touch: boolean): string | null {
    const t = (touch ? 26 : 12) / fit.k;
    const nx = Math.abs(x - c.x) < t ? 'w' : Math.abs(x - (c.x + c.w)) < t ? 'e' : '';
    const ny = Math.abs(y - c.y) < t ? 'n' : Math.abs(y - (c.y + c.h)) < t ? 's' : '';
    if ((nx || ny) && x > c.x - t && x < c.x + c.w + t && y > c.y - t && y < c.y + c.h + t) return ny + nx;
    if (x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h) return 'move';
    return null;
  }

  function cropDown(e: PointerEvent) {
    if (!cropDraft) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = cropPoint(e);
    const h = cropHandle(cropDraft, p.x, p.y, e.pointerType !== 'mouse');
    drag = { mode: h || 'new', ox: p.x, oy: p.y, c: { ...cropDraft } };
  }

  function cropMove(e: PointerEvent) {
    if (!drag) return;
    const p = cropPoint(e);
    const ratio = ASPECTS.find((a) => a.id === aspect)?.r ?? null;
    const o = drag.c;
    const dx = p.x - drag.ox;
    const dy = p.y - drag.oy;
    let r: VRect;
    if (drag.mode === 'move') {
      r = { ...o, x: Math.max(0, Math.min(vw - o.w, o.x + dx)), y: Math.max(0, Math.min(vh - o.h, o.y + dy)) };
    } else if (drag.mode === 'new') {
      r = { x: Math.min(drag.ox, p.x), y: Math.min(drag.oy, p.y), w: Math.abs(dx), h: Math.abs(dy) };
      if (ratio) r.h = r.w / ratio;
    } else {
      let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
      if (drag.mode.includes('w')) x0 += dx;
      if (drag.mode.includes('e')) x1 += dx;
      if (drag.mode.includes('n')) y0 += dy;
      if (drag.mode.includes('s')) y1 += dy;
      r = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
      if (ratio) {
        if (drag.mode === 'n' || drag.mode === 's') r.w = r.h * ratio;
        else r.h = r.w / ratio;
        if (drag.mode.includes('n')) r.y = o.y + o.h - r.h;
        if (drag.mode.includes('w')) r.x = o.x + o.w - r.w;
      }
    }
    r.x = Math.max(0, r.x);
    r.y = Math.max(0, r.y);
    r.w = Math.max(16, Math.min(vw - r.x, r.w));
    r.h = Math.max(16, Math.min(vh - r.y, r.h));
    cropDraft = r;
  }

  function cropUp() {
    drag = null;
  }

  // ---------------------------------------------------------------- timeline
  let lineEl = $state<HTMLDivElement>();
  let lineW = $state(0);
  let thumbs = $state<HTMLCanvasElement[]>([]);
  let thumbJob = 0;
  const thumbCount = $derived(Math.max(4, Math.min(24, Math.round(lineW / 84))));

  $effect(() => {
    // rebuild the frame strip when the width or the video changes
    const n = thumbCount;
    if (!ready || !(duration > 0) || !n) return;
    const job = ++thumbJob;
    buildThumbs(n, job);
  });

  async function buildThumbs(n: number, job: number) {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.src = entry.src;
    try {
      await new Promise<void>((res, rej) => {
        v.onloadeddata = () => res();
        v.onerror = () => rej(new Error('no video'));
      });
    } catch {
      return;
    }
    // Canvases are shown directly: a video from another origin can be drawn but not read back.
    const cw = Math.max(40, Math.round((lineW / n) * 2));
    const ch = 120;
    const out: HTMLCanvasElement[] = [];
    for (let i = 0; i < n; i++) {
      if (job !== thumbJob) return;
      const t = ((i + 0.5) * duration) / n;
      await new Promise<void>((res) => {
        const done = () => {
          v.removeEventListener('seeked', done);
          res();
        };
        v.addEventListener('seeked', done);
        v.currentTime = Math.min(duration - 0.05, t);
        setTimeout(done, 1500);
      });
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const sw = v.videoWidth || vw || 16;
      const sh = v.videoHeight || vh || 9;
      const k = Math.max(cw / sw, ch / sh);
      try {
        c.getContext('2d')!.drawImage(v, (cw - sw * k) / 2, (ch - sh * k) / 2, sw * k, sh * k);
      } catch {
        /* leave the cell empty */
      }
      out.push(c);
      thumbs = [...out];
    }
    v.removeAttribute('src');
    v.load();
  }

  function put(node: HTMLElement, c: HTMLCanvasElement | undefined) {
    const set = (x?: HTMLCanvasElement) => {
      node.replaceChildren();
      if (x) node.appendChild(x);
    };
    set(c);
    return { update: set };
  }

  const pct = (t: number) => (duration > 0 ? (t / duration) * 100 : 0);

  let lineDrag: null | 'seek' | 'a' | 'b' = null;
  function lineTime(e: PointerEvent) {
    const b = lineEl!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * duration;
  }

  function lineDown(e: PointerEvent, what: 'seek' | 'a' | 'b') {
    e.stopPropagation();
    if (!(duration > 0) || !lineEl) return;
    lineEl.setPointerCapture(e.pointerId);
    lineDrag = what;
    if (what === 'seek') {
      if (playing) togglePlay();
      seek(lineTime(e));
    }
  }

  function lineMove(e: PointerEvent) {
    if (!lineDrag) return;
    const t = lineTime(e);
    if (lineDrag === 'seek') seek(t);
    else if (lineDrag === 'a') {
      doc.trim = [Math.max(0, Math.min(t, kept[1] - 0.3)), kept[1]];
      seek(doc.trim[0]);
    } else {
      doc.trim = [kept[0], Math.min(duration, Math.max(t, kept[0] + 0.3))];
      seek(doc.trim[1]);
    }
  }

  function lineUp() {
    if (lineDrag === 'a' || lineDrag === 'b') {
      if (doc.trim && doc.trim[0] <= 0.05 && doc.trim[1] >= duration - 0.05) doc.trim = null;
      commit();
    }
    lineDrag = null;
  }

  // ---------------------------------------------------------------- frame to screenshot
  async function saveFrame() {
    if (savingFrame) return;
    savingFrame = true;
    try {
      if (playing) togglePlay();
      const id = await frameToCapture(entry, cur, doc.crop, video);
      await refreshLibrary();
      toast('Frame saved as a screenshot', 'ok', { label: 'Open it', run: () => openEntry(id) });
    } catch (e) {
      toast(`Could not save the frame: ${errText(e)}`, 'error');
    } finally {
      savingFrame = false;
    }
  }

  // ---------------------------------------------------------------- keys
  function key(e: KeyboardEvent) {
    if (exportOpen) return;
    const tgt = e.target as HTMLElement;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA')) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === ' ') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      seek(cur + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 0.1));
    } else if (ctrl && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (ctrl && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    } else if (ctrl && (e.key.toLowerCase() === 'e' || e.key.toLowerCase() === 's')) {
      e.preventDefault();
      exportOpen = true;
    } else if (e.key === 'Escape') {
      if (cropMode) {
        cropMode = false;
        cropDraft = null;
      } else close();
    } else if (e.key === 'Enter' && cropMode) {
      applyCrop();
    } else if (!ctrl && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'i') setStart();
      else if (k === 'o') setEnd();
      else if (k === 'c') (cropMode ? applyCrop : enterCrop)();
      else if (k === 'm') toggleMute();
    }
  }

  function close() {
    if (cropMode) applyCrop();
    if (playing) video?.pause();
    onClose();
  }

  const snapshot = () => $state.snapshot(doc) as VideoDoc;
</script>

<div class="veditor">
  <header class="top">
    <button class="icon-btn" onclick={close} aria-label="Back to library" title="Back to library"><Icon name="back" /></button>
    <div class="ttl">
      <span class="when">{title}</span>
      <span class="dims">{outSize}, {formatTime(keptLen)}{doc.mute ? ', no sound' : ''}</span>
    </div>
    <div class="grow"></div>
    <button class="icon-btn" onclick={undo} disabled={hIndex <= 0} aria-label="Undo" title="Undo (Ctrl+Z)"><Icon name="undo" /></button>
    <button class="icon-btn" onclick={redo} disabled={hIndex >= hLen - 1} aria-label="Redo" title="Redo (Ctrl+Y)"><Icon name="redo" /></button>
    <button class="ghost wide-only" onclick={saveFrame} disabled={savingFrame || !ready}><Icon name="image" size={18} />Save frame</button>
    <button class="primary" onclick={() => (exportOpen = true)}><Icon name="export" size={18} />Export</button>
  </header>

  <div class="props">
    {#if cropMode}
      <div class="group" role="radiogroup" aria-label="Aspect ratio">
        {#each ASPECTS as a}
          <button class="chip" class:on={aspect === a.id} role="radio" aria-checked={aspect === a.id} onclick={() => setAspect(a.id)}>{a.label}</button>
        {/each}
      </div>
      <div class="group end">
        <button class="ghost small" onclick={resetCrop}>Reset</button>
        <button class="primary small" onclick={applyCrop}><Icon name="check" size={16} />Apply crop</button>
      </div>
    {:else}
      <button class="chip" class:on={!!shownCrop} onclick={enterCrop} aria-label="Crop the picture"><Icon name="crop" size={16} />{shownCrop ? 'Change crop' : 'Crop'}</button>
      <button class="chip" class:on={doc.mute} aria-pressed={doc.mute} onclick={toggleMute}><Icon name={doc.mute ? 'mute' : 'sound'} size={16} />{doc.mute ? 'Sound off' : 'Sound on'}</button>
      <button class="chip phone-only" onclick={saveFrame} disabled={savingFrame || !ready}><Icon name="image" size={16} />Save frame</button>
      {#if shownCrop}
        <button
          class="ghost small"
          onclick={() => {
            doc.crop = null;
            commit();
          }}>Remove crop</button
        >
      {/if}
    {/if}
  </div>

  <div class="stage" bind:clientWidth={stageW} bind:clientHeight={stageH}>
    {#if failed}
      <div class="msg">{failed}</div>
    {/if}
    <div class="frame" style="left:{fit.left}px;top:{fit.top}px;width:{fit.w}px;height:{fit.h}px">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video
        bind:this={video}
        src={entry.src}
        preload="auto"
        playsinline
        style="left:{-view.x * fit.k}px;top:{-view.y * fit.k}px;width:{(vw || 16) * fit.k}px;height:{(vh || 9) * fit.k}px"
        onloadedmetadata={onMeta}
        onerror={onError}
        onpause={() => (playing = false)}
        onseeked={() => video && (cur = video.currentTime)}
        onclick={togglePlay}
      ></video>
      {#if cropMode && cropDraft}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="crop" onpointerdown={cropDown} onpointermove={cropMove} onpointerup={cropUp} onpointercancel={cropUp}>
          <svg width={fit.w} height={fit.h}>
            <path
              class="shade"
              fill-rule="evenodd"
              d={`M0 0H${fit.w}V${fit.h}H0Z M${cropDraft.x * fit.k} ${cropDraft.y * fit.k}h${cropDraft.w * fit.k}v${cropDraft.h * fit.k}h${-cropDraft.w * fit.k}Z`}
            />
            <rect class="edge" x={cropDraft.x * fit.k} y={cropDraft.y * fit.k} width={cropDraft.w * fit.k} height={cropDraft.h * fit.k} />
            {#each [1, 2] as i}
              <line class="third" x1={(cropDraft.x + (cropDraft.w * i) / 3) * fit.k} x2={(cropDraft.x + (cropDraft.w * i) / 3) * fit.k} y1={cropDraft.y * fit.k} y2={(cropDraft.y + cropDraft.h) * fit.k} />
              <line class="third" y1={(cropDraft.y + (cropDraft.h * i) / 3) * fit.k} y2={(cropDraft.y + (cropDraft.h * i) / 3) * fit.k} x1={cropDraft.x * fit.k} x2={(cropDraft.x + cropDraft.w) * fit.k} />
            {/each}
            {#each [[0, 0], [1, 0], [0, 1], [1, 1]] as [fx, fy]}
              <rect class="handle" x={(cropDraft.x + cropDraft.w * fx) * fit.k - 7} y={(cropDraft.y + cropDraft.h * fy) * fit.k - 7} width="14" height="14" />
            {/each}
          </svg>
          <span class="csize">{Math.round(cropDraft.w)} × {Math.round(cropDraft.h)}</span>
        </div>
      {/if}
    </div>
    {#if !cropMode && ready && !playing}
      <button class="bigplay" onclick={togglePlay} aria-label="Play" style="left:{fit.left + fit.w / 2}px;top:{fit.top + fit.h / 2}px"><Icon name="play" size={30} stroke={2} /></button>
    {/if}
  </div>

  <div class="transport">
    <button class="icon-btn" onclick={togglePlay} disabled={!ready || cropMode} aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (Space)">
      <Icon name={playing ? 'pause' : 'play'} />
    </button>
    <span class="time"><b>{formatTime(cur, true)}</b> / {formatTime(duration)}</span>
    <div class="grow"></div>
    <button class="ghost small" onclick={setStart} disabled={!ready} title="Start here (I)"><Icon name="trimstart" size={16} />Start here</button>
    <button class="ghost small" onclick={setEnd} disabled={!ready} title="End here (O)"><Icon name="trimend" size={16} />End here</button>
    {#if doc.trim}
      <button class="ghost small" onclick={resetTrim}>Keep all</button>
    {/if}
  </div>

  <div class="timeline">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="line" bind:this={lineEl} bind:clientWidth={lineW} onpointerdown={(e) => lineDown(e, 'seek')} onpointermove={lineMove} onpointerup={lineUp} onpointercancel={lineUp}>
      <div class="strip">
        {#each Array(thumbCount) as _, i}
          <span class="cell" use:put={thumbs[i]}></span>
        {/each}
      </div>
      <div class="dim" style="left:0;width:{pct(kept[0])}%"></div>
      <div class="dim" style="left:{pct(kept[1])}%;right:0"></div>
      <div class="kept" style="left:{pct(kept[0])}%;width:{pct(kept[1]) - pct(kept[0])}%"></div>
      <button class="grip a" style="left:{pct(kept[0])}%" onpointerdown={(e) => lineDown(e, 'a')} aria-label="Drag to set the start"><span></span></button>
      <button class="grip b" style="left:{pct(kept[1])}%" onpointerdown={(e) => lineDown(e, 'b')} aria-label="Drag to set the end"><span></span></button>
      <div class="head" style="left:{pct(cur)}%"></div>
    </div>
    <div class="marks">
      <span>{formatTime(kept[0], true)}</span>
      <span class="keptlen">Keeping {formatTime(keptLen, true)}</span>
      <span>{formatTime(kept[1], true)}</span>
    </div>
  </div>
</div>

{#if exportOpen}
  <VideoExportSheet {entry} doc={snapshot()} width={vw} height={vh} {duration} onClose={() => (exportOpen = false)} />
{/if}

<style>
  .veditor {
    position: fixed;
    inset: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr) auto auto;
    background: var(--bg);
    color: var(--text);
    padding-top: env(safe-area-inset-top);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .top {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--line);
    background: var(--surface);
  }
  .ttl {
    display: flex;
    flex-direction: column;
    line-height: 1.2;
    min-width: 0;
    margin-left: 4px;
  }
  .when {
    font-weight: 650;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dims {
    font-size: 12.5px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .grow {
    flex: 1;
  }
  .props {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    min-height: 54px;
    padding: 6px 14px;
    border-bottom: 1px solid var(--line);
    background: var(--surface);
  }
  .group {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .group.end {
    margin-left: auto;
  }
  .stage {
    position: relative;
    overflow: hidden;
    background: var(--canvas);
    min-height: 0;
  }
  .frame {
    position: absolute;
    overflow: hidden;
    background: #000;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.28);
  }
  video {
    position: absolute;
    display: block;
    max-width: none;
    cursor: pointer;
  }
  .crop {
    position: absolute;
    inset: 0;
    touch-action: none;
    cursor: crosshair;
  }
  .crop svg {
    display: block;
  }
  .shade {
    fill: rgba(0, 0, 0, 0.55);
  }
  .edge {
    fill: none;
    stroke: #fff;
    stroke-width: 2;
  }
  .third {
    stroke: rgba(255, 255, 255, 0.4);
    stroke-width: 1;
  }
  .handle {
    fill: #fff;
    stroke: rgba(0, 0, 0, 0.6);
  }
  .csize {
    position: absolute;
    left: 8px;
    top: 8px;
    padding: 3px 8px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.7);
    color: #fff;
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .bigplay {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 64px;
    height: 64px;
    border-radius: 50%;
    border: 0;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.55);
    color: #fff;
    cursor: pointer;
    padding-left: 4px;
  }
  .bigplay:hover {
    background: var(--accent);
    color: var(--on-accent);
  }
  .msg {
    position: absolute;
    inset: auto 0 16px;
    text-align: center;
    color: var(--muted);
    z-index: 2;
  }
  .transport {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    padding: 8px 14px 4px;
    background: var(--surface);
    border-top: 1px solid var(--line);
  }
  .time {
    font-variant-numeric: tabular-nums;
    color: var(--muted);
    font-size: 14px;
  }
  .time b {
    color: var(--text);
    font-weight: 650;
  }
  .timeline {
    padding: 6px 14px 12px;
    background: var(--surface);
  }
  .line {
    position: relative;
    height: 60px;
    border-radius: var(--radius);
    background: var(--surface-2);
    touch-action: none;
    cursor: pointer;
    user-select: none;
  }
  .strip {
    position: absolute;
    inset: 0;
    display: flex;
    overflow: hidden;
    border-radius: var(--radius);
  }
  .cell {
    flex: 1;
    min-width: 0;
    height: 100%;
    background: var(--canvas);
    border-right: 1px solid rgba(0, 0, 0, 0.2);
  }
  .cell :global(canvas) {
    width: 100%;
    height: 100%;
    display: block;
    pointer-events: none;
  }
  .dim {
    position: absolute;
    top: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--surface) 70%, transparent);
    pointer-events: none;
  }
  .kept {
    position: absolute;
    top: 0;
    bottom: 0;
    border: 3px solid var(--accent);
    border-left-width: 0;
    border-right-width: 0;
    pointer-events: none;
  }
  .grip {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 22px;
    margin-left: -11px;
    border: 0;
    padding: 0;
    background: transparent;
    cursor: ew-resize;
    touch-action: none;
  }
  .grip span {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 5px;
    width: 12px;
    border-radius: 4px;
    background: var(--accent);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
  }
  .grip span::after {
    content: '';
    position: absolute;
    left: 5px;
    top: 35%;
    bottom: 35%;
    width: 2px;
    border-radius: 1px;
    background: var(--on-accent);
  }
  .head {
    position: absolute;
    top: -6px;
    bottom: -6px;
    width: 2px;
    margin-left: -1px;
    background: var(--text);
    pointer-events: none;
  }
  .head::before {
    content: '';
    position: absolute;
    top: 0;
    left: -5px;
    border: 6px solid transparent;
    border-top-color: var(--text);
  }
  .marks {
    display: flex;
    justify-content: space-between;
    margin-top: 6px;
    font-size: 12.5px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .keptlen {
    color: var(--text);
    font-weight: 600;
  }
  .phone-only {
    display: none;
  }
  @media (max-width: 760px) {
    .wide-only {
      display: none;
    }
    .top {
      padding: 6px 8px;
      gap: 2px;
    }
    .top .primary {
      padding: 0 12px;
    }
    .transport .ghost.small {
      padding: 0 9px;
    }
    .phone-only {
      display: inline-flex;
    }
    .props {
      padding: 6px 10px;
    }
    .transport,
    .timeline {
      padding-left: 10px;
      padding-right: 10px;
    }
  }
</style>
