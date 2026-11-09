<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { askVideoPath, exportVideo, reveal, type CaptureEntry } from '../lib/native';
  import { cleanCrop, formatBytes, formatTime, isTrimmed, keptRange, scaledSize, type VideoDoc } from '../lib/video/vdoc';
  import { settings, saveSettings, fileName, idDate } from '../lib/settings.svelte';
  import { platform } from '../lib/platform';
  import { toast, errText } from '../lib/ui.svelte';

  let {
    entry,
    doc,
    width,
    height,
    duration,
    onClose,
  }: { entry: CaptureEntry; doc: VideoDoc; width: number; height: number; duration: number; onClose: () => void } = $props();

  const SIZES = [
    { v: 0, label: 'Original' },
    { v: 1080, label: '1080p' },
    { v: 720, label: '720p' },
  ];
  const GIF_WIDTHS = [480, 720, 960];
  const GIF_FPS = [10, 15, 24];

  let busy = $state('');
  let progress = $state(0);
  let edited = $state<string | null>(null);

  const stem = $derived(fileName(settings.nameTemplate, 'x', idDate(entry.id)).replace(/\.x$/, ''));
  const name = $derived(edited ?? stem);
  const ext = $derived(settings.videoFormat === 'gif' ? 'gif' : 'mp4');
  const fullName = $derived(`${name.trim() || stem}.${ext}`);
  const crop = $derived(cleanCrop(doc.crop, width, height));
  const srcW = $derived(crop ? crop.w : width);
  const srcH = $derived(crop ? crop.h : height);
  const range = $derived(keptRange(doc, duration));
  const clip = $derived(Math.max(0, range[1] - range[0]));
  /** The chosen size, or Original when the video is already smaller than it. */
  const effMax = $derived(settings.videoMaxShort > 0 && Math.min(srcW, srcH) > settings.videoMaxShort ? settings.videoMaxShort : 0);
  const changed = $derived(!!crop || doc.mute || (duration > 0 && isTrimmed(doc, duration)) || effMax > 0);
  const gifW = $derived(Math.min(settings.gifWidth, srcW || settings.gifWidth));
  const gifH = $derived(srcW ? Math.round((srcH * gifW) / srcW) : 0);

  /** A rough guess, so a long GIF does not come as a surprise. */
  const estimate = $derived.by(() => {
    if (settings.videoFormat === 'gif') return gifW * gifH * settings.gifFps * clip * 0.045;
    const [w, h] = scaledSize(srcW, srcH, effMax);
    if (!changed && entry.bytes) return entry.bytes;
    const perSec = entry.bytes && duration ? entry.bytes / duration : w * h * 3;
    const k = width && height ? (w * h) / (width * height) : 1;
    return perSec * Math.max(0.15, k) * clip;
  });

  function sizeLabel(v: number) {
    const [w, h] = scaledSize(srcW, srcH, v);
    return v && Math.min(srcW, srcH) <= v ? `${srcW} × ${srcH}` : `${w} × ${h}`;
  }

  function set<K extends 'videoFormat' | 'videoMaxShort' | 'gifWidth' | 'gifFps'>(k: K, v: (typeof settings)[K]) {
    settings[k] = v;
    saveSettings();
  }

  onMount(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  async function run(label: string, action: 'save' | 'saveas' | 'copy' | 'share') {
    if (busy) return;
    let path: string | undefined;
    if (action === 'saveas') {
      const p = await askVideoPath(fullName, ext);
      if (!p) return;
      path = p;
    }
    busy = label;
    progress = 0;
    try {
      const r = await exportVideo(
        entry,
        doc,
        {
          format: settings.videoFormat,
          maxShort: effMax,
          gifWidth: settings.gifWidth,
          gifFps: settings.gifFps,
          name: fullName,
          action,
          path,
          dir: settings.exportDir || undefined,
        },
        (f) => (progress = f),
      );
      if (action === 'copy') toast('Copied. Paste it into a chat, an email or a folder.');
      else if (action === 'share') {
        /* the share sheet is the feedback */
      } else if (platform === 'windows' && r.path) toast(`Saved ${fullName}`, 'ok', { label: 'Show in folder', run: () => reveal(r.path!) });
      else toast(`Saved to ${r.location.includes('/') ? r.location.replace(/\/[^/]*$/, '') : r.location}`);
      if (action !== 'share') onClose();
    } catch (e) {
      toast(`${label} failed: ${errText(e)}`, 'error');
    } finally {
      busy = '';
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="scrim" onclick={() => !busy && onClose()}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="vexport-title">
  <header>
    <h2 id="vexport-title">Export video</h2>
    <button class="icon-btn" onclick={onClose} disabled={!!busy} aria-label="Close"><Icon name="close" /></button>
  </header>

  <div class="field">
    <span class="label">Format</span>
    <div class="seg" role="radiogroup" aria-label="Format">
      <button role="radio" aria-checked={settings.videoFormat === 'mp4'} class:on={settings.videoFormat === 'mp4'} onclick={() => set('videoFormat', 'mp4')}>
        <b>MP4 video</b><small>Plays everywhere, with sound</small>
      </button>
      <button role="radio" aria-checked={settings.videoFormat === 'gif'} class:on={settings.videoFormat === 'gif'} onclick={() => set('videoFormat', 'gif')}>
        <b>GIF</b><small>Loops, no sound</small>
      </button>
    </div>
  </div>

  {#if settings.videoFormat === 'mp4'}
    <div class="field">
      <span class="label">Size</span>
      <div class="seg" role="radiogroup" aria-label="Size">
        {#each SIZES as sz}
          {@const same = sz.v > 0 && Math.min(srcW, srcH) <= sz.v}
          <button
            role="radio"
            aria-checked={effMax === sz.v}
            class:on={effMax === sz.v}
            disabled={same}
            onclick={() => set('videoMaxShort', sz.v)}
            title={same ? 'The video is already this size or smaller' : undefined}
          >
            <b>{sz.label}</b><small>{same ? 'No change' : sizeLabel(sz.v)}</small>
          </button>
        {/each}
      </div>
    </div>
  {:else}
    <div class="field">
      <span class="label">Width</span>
      <div class="seg" role="radiogroup" aria-label="GIF width">
        {#each GIF_WIDTHS as w}
          <button role="radio" aria-checked={settings.gifWidth === w} class:on={settings.gifWidth === w} onclick={() => set('gifWidth', w)}>
            <b>{w}px</b>
          </button>
        {/each}
      </div>
    </div>
    <div class="field">
      <span class="label">Smoothness</span>
      <div class="seg" role="radiogroup" aria-label="Frames per second">
        {#each GIF_FPS as f}
          <button role="radio" aria-checked={settings.gifFps === f} class:on={settings.gifFps === f} onclick={() => set('gifFps', f)}>
            <b>{f} fps</b>
          </button>
        {/each}
      </div>
    </div>
    {#if clip > 20}
      <p class="note warn"><Icon name="warn" size={16} />GIFs grow large past 20 seconds. Trim it, or pick MP4.</p>
    {/if}
  {/if}

  <label class="field">
    <span class="label">File name</span>
    <div class="name">
      <input type="text" value={name} oninput={(e) => (edited = (e.currentTarget as HTMLInputElement).value)} spellcheck="false" autocomplete="off" disabled={!!busy} />
      <span class="ext">.{ext}</span>
    </div>
  </label>

  <p class="meta">
    {formatTime(clip, true)}
    {#if settings.videoFormat === 'gif'}at {gifW} × {gifH}{:else}at {sizeLabel(effMax)}{doc.mute ? ', no sound' : ''}{/if}, roughly {formatBytes(estimate)}
  </p>

  {#if busy}
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress * 100)}>
      <div class="bar" style="width:{Math.max(3, progress * 100)}%"></div>
      <span>{busy === 'Copy' ? 'Preparing the copy' : busy === 'Share' ? 'Preparing to share' : 'Exporting'}… {Math.round(progress * 100)}%</span>
    </div>
  {:else}
    <div class="actions">
      {#if platform === 'android'}
        <button class="primary" onclick={() => run('Save', 'save')}><Icon name="save" size={18} />Save to gallery</button>
        <button class="ghost" onclick={() => run('Share', 'share')}><Icon name="share" size={18} />Share</button>
      {:else}
        <button class="primary" onclick={() => run('Save', 'save')}><Icon name="save" size={18} />Save</button>
        <button class="ghost" onclick={() => run('Save', 'saveas')}><Icon name="folder" size={18} />Save as…</button>
        <button class="ghost" onclick={() => run('Copy', 'copy')}><Icon name="copy" size={18} />Copy</button>
      {/if}
    </div>
  {/if}
  <p class="where">
    {#if platform === 'android'}
      {settings.videoFormat === 'gif' ? 'GIFs go to Pictures/Framegrab.' : 'Videos go to Movies/Framegrab.'}
    {:else}
      Save puts it in {settings.exportDir || 'Videos\\Framegrab'}. Copy puts the file on the clipboard.
    {/if}
  </p>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    background: var(--scrim);
    z-index: 40;
  }
  .sheet {
    position: fixed;
    z-index: 41;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(540px, calc(100vw - 24px));
    max-height: calc(100vh - 24px);
    overflow-y: auto;
    background: var(--surface);
    color: var(--text);
    border-radius: var(--radius-lg);
    border: 1px solid var(--line);
    padding: 18px 20px 20px;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.3);
  }
  @media (max-width: 600px) {
    .sheet {
      top: auto;
      bottom: 0;
      transform: translateX(-50%);
      width: 100vw;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
      padding-bottom: calc(20px + env(safe-area-inset-bottom));
    }
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }
  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: var(--display-weight);
  }
  .field {
    display: block;
    margin: 14px 0;
  }
  .label {
    display: block;
    font-size: 14px;
    color: var(--muted);
    margin-bottom: 6px;
  }
  .seg {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 4px;
    padding: 4px;
    border-radius: calc(var(--radius) + 4px);
    background: var(--surface-2);
  }
  .seg button {
    min-height: 44px;
    border: 0;
    border-radius: var(--radius);
    background: transparent;
    color: var(--text);
    font: 600 14px var(--font);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 4px 6px;
    text-align: center;
  }
  .seg button small {
    font-weight: 400;
    font-size: 11.5px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .seg button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .seg button.on {
    background: var(--surface);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
    outline: 2px solid var(--accent);
  }
  .name {
    display: flex;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
    padding: 0 10px;
  }
  .name input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    font: 15px var(--font);
    padding: 10px 0;
    outline: none;
  }
  .name:focus-within {
    border-color: var(--accent);
  }
  .ext {
    color: var(--muted);
  }
  .meta,
  .where,
  .note {
    color: var(--muted);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .note {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .note.warn {
    color: var(--danger);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
  }
  .actions button {
    flex: 1 1 auto;
  }
  .progress {
    position: relative;
    height: 40px;
    border-radius: var(--radius);
    background: var(--surface-2);
    overflow: hidden;
    margin-top: 6px;
  }
  .bar {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--accent);
    opacity: 0.85;
    transition: width 0.3s ease;
  }
  .progress span {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-weight: 600;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
</style>
