<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import type { Doc } from '../lib/editor/doc';
  import { viewRect } from '../lib/editor/doc';
  import { FORMATS, encode, formatInfo } from '../lib/editor/export';
  import { canvasToBlob, renderFinal } from '../lib/editor/render';
  import { copyImage, reveal, saveAs, saveExport, shareImage, type CaptureEntry } from '../lib/native';
  import { settings, saveSettings, fileName, idDate } from '../lib/settings.svelte';
  import { platform } from '../lib/platform';
  import { toast, errText } from '../lib/ui.svelte';

  let { entry, base, doc, onClose }: { entry: CaptureEntry; base: HTMLCanvasElement; doc: Doc; onClose: () => void } = $props();

  const SCALES = [1, 0.75, 0.5, 0.25];
  let busy = $state('');
  const stem = $derived(fileName(settings.nameTemplate, 'x', idDate(entry.id)).replace(/\.x$/, ''));
  let edited = $state<string | null>(null);
  const name = $derived(edited ?? stem);
  let sizeLabel = $state('');

  const info = $derived(formatInfo(settings.exportFormat));
  const v = $derived(viewRect(doc, base.width, base.height));
  const px = (s: number) => `${Math.round(v.w * s)} × ${Math.round(v.h * s)}`;
  const fullName = $derived(`${name.trim() || stem}.${info.ext}`);

  function pickFormat(f: typeof settings.exportFormat) {
    settings.exportFormat = f;
    saveSettings();
    estimate();
  }

  let estTimer: ReturnType<typeof setTimeout> | undefined;
  function estimate() {
    clearTimeout(estTimer);
    sizeLabel = '';
    estTimer = setTimeout(async () => {
      try {
        const b = await encode(base, doc, settings.exportFormat, settings.quality, settings.scale);
        sizeLabel = b.size > 1048576 ? `${(b.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b.size / 1024))} KB`;
      } catch {
        sizeLabel = '';
      }
    }, 250);
  }
  onMount(() => {
    estimate();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  async function run(label: string, f: () => Promise<void>) {
    if (busy) return;
    busy = label;
    try {
      await f();
    } catch (e) {
      toast(`${label} failed: ${errText(e)}`, 'error');
    } finally {
      busy = '';
    }
  }

  const save = () =>
    run('Save', async () => {
      const blob = await encode(base, doc, settings.exportFormat, settings.quality, settings.scale);
      const r = await saveExport(blob, fullName, settings.exportDir);
      if (platform === 'windows' && r.path) toast(`Saved ${fullName}`, 'ok', { label: 'Show in folder', run: () => reveal(r.path!) });
      else toast(`Saved to ${r.location.replace(/\/[^/]*$/, '')}`);
      onClose();
    });

  const saveAsDialog = () =>
    run('Save', async () => {
      const blob = await encode(base, doc, settings.exportFormat, settings.quality, settings.scale);
      const r = await saveAs(blob, fullName, info.ext);
      if (!r) return;
      toast(`Saved ${fullName}`, 'ok', r.path ? { label: 'Show in folder', run: () => reveal(r.path!) } : undefined);
      onClose();
    });

  const copy = () =>
    run('Copy', async () => {
      const c = renderFinal(base, doc, settings.scale);
      await copyImage(await canvasToBlob(c, 'image/png'));
      toast('Copied to the clipboard');
      onClose();
    });

  const share = () =>
    run('Share', async () => {
      const blob = await encode(base, doc, settings.exportFormat, settings.quality, settings.scale);
      await shareImage(blob, fullName);
    });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="scrim" onclick={onClose}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="export-title">
  <header>
    <h2 id="export-title">Export</h2>
    <button class="icon-btn" onclick={onClose} aria-label="Close"><Icon name="close" /></button>
  </header>

  <div class="field">
    <span class="label">Format</span>
    <div class="seg" role="radiogroup" aria-label="Format">
      {#each FORMATS as f}
        <button role="radio" aria-checked={settings.exportFormat === f.id} class:on={settings.exportFormat === f.id} onclick={() => pickFormat(f.id)}>{f.label}</button>
      {/each}
    </div>
  </div>

  {#if info.lossy}
    <label class="field">
      <span class="label">Quality <output>{Math.round(settings.quality * 100)}%</output></span>
      <input
        type="range"
        min="0.4"
        max="1"
        step="0.01"
        bind:value={settings.quality}
        onchange={() => {
          saveSettings();
          estimate();
        }}
      />
    </label>
  {/if}

  <div class="field">
    <span class="label">Size</span>
    <div class="seg" role="radiogroup" aria-label="Size">
      {#each SCALES as s}
        <button
          role="radio"
          aria-checked={settings.scale === s}
          class:on={settings.scale === s}
          onclick={() => {
            settings.scale = s;
            saveSettings();
            estimate();
          }}
        >
          <b>{Math.round(s * 100)}%</b><small>{px(s)}</small>
        </button>
      {/each}
    </div>
  </div>

  <label class="field">
    <span class="label">File name</span>
    <div class="name">
      <input type="text" value={name} oninput={(e) => (edited = (e.currentTarget as HTMLInputElement).value)} spellcheck="false" autocomplete="off" />
      <span class="ext">.{info.ext}</span>
    </div>
  </label>

  <p class="meta">
    {info.label}, {px(settings.scale)} pixels{#if sizeLabel}, about {sizeLabel}{/if}
  </p>

  <div class="actions">
    {#if platform === 'android'}
      <button class="primary" onclick={save} disabled={!!busy}><Icon name="save" size={18} />{busy === 'Save' ? 'Saving…' : 'Save to gallery'}</button>
      <button class="ghost" onclick={share} disabled={!!busy}><Icon name="share" size={18} />Share</button>
      <button class="ghost" onclick={copy} disabled={!!busy}><Icon name="copy" size={18} />Copy</button>
    {:else}
      <button class="primary" onclick={save} disabled={!!busy}><Icon name="save" size={18} />{busy === 'Save' ? 'Saving…' : 'Save'}</button>
      <button class="ghost" onclick={saveAsDialog} disabled={!!busy}><Icon name="folder" size={18} />Save as…</button>
      <button class="ghost" onclick={copy} disabled={!!busy}><Icon name="copy" size={18} />Copy</button>
    {/if}
  </div>
  <p class="where">
    {#if platform === 'android'}
      Saves into {info.ext === 'pdf' ? 'Download/Framegrab' : 'Pictures/Framegrab'}. Copy always copies a PNG.
    {:else}
      Save puts it in {settings.exportDir || 'Pictures\\Framegrab'}. Copy always copies a PNG.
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
    width: min(520px, calc(100vw - 24px));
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
    display: flex;
    justify-content: space-between;
    font-size: 14px;
    color: var(--muted);
    margin-bottom: 6px;
  }
  .label output {
    color: var(--text);
    font-variant-numeric: tabular-nums;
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
    min-height: 40px;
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
    padding: 4px;
  }
  .seg button small {
    font-weight: 400;
    font-size: 11.5px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .seg button.on {
    background: var(--surface);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
    outline: 2px solid var(--accent);
  }
  input[type='range'] {
    width: 100%;
    accent-color: var(--accent);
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
  .where {
    color: var(--muted);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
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
</style>
