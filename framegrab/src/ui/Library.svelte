<script lang="ts">
  import Icon from './Icon.svelte';
  import { ui, toast, errText, refreshLibrary } from '../lib/ui.svelte';
  import { removeCaptures, saveExport, type CaptureEntry } from '../lib/native';
  import { encodeEntry, formatInfo } from '../lib/editor/export';
  import { settings, fileName, idDate } from '../lib/settings.svelte';

  let { onOpen }: { onOpen: (id: string) => void } = $props();

  let selecting = $state(false);
  let picked = $state<Set<string>>(new Set());
  let busy = $state(false);

  const groups = $derived.by(() => {
    const out: { label: string; items: { e: CaptureEntry; n: number }[] }[] = [];
    const total = ui.entries.length;
    const today = new Date();
    const yest = new Date(Date.now() - 86400000);
    const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
    ui.entries.forEach((e, i) => {
      const d = idDate(e.id);
      const label = same(d, today)
        ? 'Today'
        : same(d, yest)
          ? 'Yesterday'
          : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
      let g = out[out.length - 1];
      if (!g || g.label !== label) out.push((g = { label, items: [] }));
      g.items.push({ e, n: total - i });
    });
    return out;
  });

  function time(id: string) {
    return idDate(id).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function toggle(id: string) {
    const s = new Set(picked);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    picked = s;
    if (!s.size) selecting = false;
  }

  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  let longPressed = false;
  function pressStart(id: string, e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    longPressed = false;
    pressTimer = setTimeout(() => {
      longPressed = true;
      selecting = true;
      toggle(id);
      navigator.vibrate?.(15);
    }, 500);
  }
  function pressEnd() {
    clearTimeout(pressTimer);
  }

  function click(id: string) {
    if (longPressed) {
      longPressed = false;
      return;
    }
    if (selecting) toggle(id);
    else onOpen(id);
  }

  function cancelSelect() {
    selecting = false;
    picked = new Set();
  }

  async function del() {
    const ids = [...picked];
    if (!ids.length) return;
    if (!confirm(ids.length === 1 ? 'Delete this screenshot from Framegrab?' : `Delete ${ids.length} screenshots from Framegrab?`)) return;
    busy = true;
    try {
      await removeCaptures(ids);
      cancelSelect();
      await refreshLibrary();
      toast(ids.length === 1 ? 'Screenshot deleted' : `${ids.length} screenshots deleted`);
    } catch (e) {
      toast(`Could not delete: ${errText(e)}`, 'error');
    } finally {
      busy = false;
    }
  }

  async function exportPicked() {
    const ids = [...picked];
    busy = true;
    let done = 0;
    try {
      const info = formatInfo(settings.exportFormat);
      for (const id of ids) {
        const e = ui.entries.find((x) => x.id === id);
        if (!e) continue;
        const blob = await encodeEntry(e, settings.exportFormat, settings.quality, settings.scale);
        await saveExport(blob, fileName(settings.nameTemplate, info.ext, idDate(id)), settings.exportDir);
        done++;
      }
      toast(done === 1 ? 'Saved 1 screenshot' : `Saved ${done} screenshots`);
      cancelSelect();
    } catch (e) {
      toast(`Saved ${done}, then failed: ${errText(e)}`, 'error');
    } finally {
      busy = false;
    }
  }
</script>

<section class="lib" aria-label="Screenshots">
  <div class="head">
    <h2>Screenshots</h2>
    {#if ui.entries.length}<span class="count">{ui.entries.length}</span>{/if}
    <div class="grow"></div>
    {#if selecting}
      <span class="sel">{picked.size} selected</span>
      <button class="ghost small" onclick={exportPicked} disabled={busy || !picked.size}><Icon name="save" size={16} />Save {formatInfo(settings.exportFormat).label}</button>
      <button class="ghost small danger" onclick={del} disabled={busy || !picked.size}><Icon name="trash" size={16} />Delete</button>
      <button class="ghost small" onclick={cancelSelect}>Done</button>
    {:else if ui.entries.length}
      <button class="ghost small" onclick={() => (selecting = true)}>Select</button>
    {/if}
  </div>

  {#if ui.loading}
    <p class="empty">Reading your screenshots…</p>
  {:else if !ui.entries.length}
    <div class="empty-box">
      <Icon name="image" size={34} stroke={1.4} />
      <p>No screenshots yet. Every capture lands here first, so you can mark it up and export it.</p>
    </div>
  {:else}
    {#each groups as g (g.label)}
      <h3>{g.label}</h3>
      <ul class="grid">
        {#each g.items as { e, n } (e.id)}
          <li>
            <button
              class="frame"
              class:picked={picked.has(e.id)}
              onclick={() => click(e.id)}
              onpointerdown={(ev) => pressStart(e.id, ev)}
              onpointerup={pressEnd}
              onpointerleave={pressEnd}
              oncontextmenu={(ev) => {
                ev.preventDefault();
                selecting = true;
                toggle(e.id);
              }}
              aria-label={`Screenshot from ${time(e.id)}, ${e.width} by ${e.height}${e.hasEdits ? ', edited' : ''}`}
            >
              <span class="no" aria-hidden="true">{n}</span>
              <span class="pic"><img src={e.thumbSrc} alt="" loading="lazy" decoding="async" /></span>
              <span class="cap">
                <span>{time(e.id)}</span>
                <span class="dim">{e.width} × {e.height}</span>
                {#if e.hasEdits}<span class="edited" title="Has edits"><Icon name="pen" size={13} /></span>{/if}
              </span>
              {#if selecting}
                <span class="tick" class:on={picked.has(e.id)} aria-hidden="true"><Icon name="check" size={14} stroke={2.6} /></span>
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {/each}
  {/if}
</section>

<style>
  .lib {
    margin-top: 28px;
  }
  .head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--bg);
    padding: 8px 0;
  }
  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: var(--display-weight);
  }
  .count {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .sel {
    color: var(--muted);
    font-size: 14px;
  }
  .grow {
    flex: 1;
  }
  h3 {
    margin: 18px 0 10px;
    font-size: 15px;
    font-weight: 600;
    color: var(--muted);
  }
  .grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 14px;
  }
  @media (max-width: 520px) {
    .grid {
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
  }
  .frame {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    overflow: hidden;
  }
  .frame:hover {
    border-color: var(--muted);
  }
  .frame.picked {
    outline: 3px solid var(--select);
    outline-offset: -1px;
  }
  .pic {
    display: grid;
    place-items: center;
    aspect-ratio: 4 / 3;
    background: var(--surface-2);
    overflow: hidden;
  }
  .pic img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    display: block;
  }
  .cap {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    font-size: 13.5px;
  }
  .dim {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .edited {
    margin-left: auto;
    color: var(--accent);
  }
  .no {
    display: none;
  }
  .tick {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.35);
    color: transparent;
    border: 2px solid #fff;
  }
  .tick.on {
    background: var(--select);
    color: #fff;
  }
  .empty {
    color: var(--muted);
  }
  .empty-box {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 28px;
    border: 1.5px dashed var(--line);
    border-radius: var(--radius-lg);
    color: var(--muted);
  }
  .empty-box p {
    margin: 0;
    max-width: 52ch;
    line-height: 1.5;
  }

  /* ---- theme motifs ---- */
  /* Contact Sheet: film strip with sprocket holes and frame numbers */
  :global([data-theme='contact']) .frame {
    background: #17120d;
    color: #f3e9d8;
    border-color: #17120d;
    padding: 14px 8px 0;
    background-image:
      radial-gradient(circle at 50% 50%, var(--holes, var(--bg)) 0 2.6px, transparent 3px),
      radial-gradient(circle at 50% 50%, var(--holes, var(--bg)) 0 2.6px, transparent 3px);
    background-size: 14px 10px, 14px 10px;
    background-repeat: repeat-x;
    background-position: 0 2px, 0 calc(100% - 2px);
  }
  :global([data-theme='contact'][data-mode='night']) .frame {
    --holes: #5a4c3b;
    background-color: #0d0a07;
    border-color: #0d0a07;
  }
  :global([data-theme='contact']) .frame .pic {
    background: #0e0a07;
  }
  :global([data-theme='contact']) .frame .cap {
    padding: 6px 2px 16px;
  }
  :global([data-theme='contact']) .frame .dim {
    color: #b5a58c;
  }
  :global([data-theme='contact']) .no {
    display: block;
    position: absolute;
    top: 14px;
    left: 12px;
    z-index: 1;
    font-size: 12px;
    font-weight: 700;
    color: #f5c518;
    text-shadow: 0 1px 2px #000;
  }
  :global([data-theme='contact'][data-mode='day']) .no {
    color: #ff5a4e;
  }
  /* Marquee: marching ants around the frame you point at */
  :global([data-theme='marquee']) .frame {
    border: 1.5px dashed var(--line);
  }
  :global([data-theme='marquee']) .frame:hover,
  :global([data-theme='marquee']) .frame:focus-visible {
    border-color: var(--select);
    animation: ants 0.9s linear infinite;
  }
  @keyframes ants {
    50% {
      border-color: color-mix(in srgb, var(--select) 45%, transparent);
    }
  }
  /* Crop Marks: printer's corner marks outside each frame */
  :global([data-theme='cropmarks']) li {
    position: relative;
    padding: 6px;
  }
  :global([data-theme='cropmarks']) li::before,
  :global([data-theme='cropmarks']) li::after {
    content: '';
    position: absolute;
    width: 12px;
    height: 12px;
    pointer-events: none;
  }
  :global([data-theme='cropmarks']) li::before {
    top: 0;
    left: 0;
    border-top: 1px solid var(--text);
    border-left: 1px solid var(--text);
  }
  :global([data-theme='cropmarks']) li::after {
    bottom: 0;
    right: 0;
    border-bottom: 1px solid var(--text);
    border-right: 1px solid var(--text);
  }
  :global([data-theme='cropmarks']) .frame {
    border-color: transparent;
  }
  :global([data-theme='cropmarks']) .edited {
    color: var(--select);
  }
  /* Lightbox: slides in white mounts on a lit table */
  :global([data-theme='lightbox']) .frame {
    border: 0;
    padding: 10px 10px 0;
    background: var(--surface);
    box-shadow: 0 0 0 1px var(--line), 0 6px 18px color-mix(in srgb, var(--accent) 14%, transparent);
  }
  :global([data-theme='lightbox']) .pic {
    border-radius: calc(var(--radius) - 6px);
  }
  @media (prefers-reduced-motion: reduce) {
    :global([data-theme='marquee']) .frame:hover {
      animation: none;
    }
  }
</style>
