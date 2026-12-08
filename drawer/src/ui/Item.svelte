<script lang="ts">
  import { formatDate, formatSize, fileKind } from '../lib/format';
  import type { Entry } from '../lib/types';
  import Icon from './Icon.svelte';
  import Thumb from './Thumb.svelte';

  let {
    entry, grid = false, selecting, selected, onopen, ontoggle, onmenu,
  }: { entry: Entry; grid?: boolean; selecting: boolean; selected: boolean; onopen: () => void; ontoggle: () => void; onmenu: (x: number, y: number) => void } = $props();

  // A long press starts selecting; the click that follows it must not also open the item.
  let timer: ReturnType<typeof setTimeout> | undefined;
  let longPressed = false;
  let sx = 0;
  let sy = 0;

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    longPressed = false;
    sx = e.clientX;
    sy = e.clientY;
    timer = setTimeout(() => {
      longPressed = true;
      navigator.vibrate?.(12);
      ontoggle();
    }, 420);
  }
  function move(e: PointerEvent) {
    if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 9) {
      clearTimeout(timer);
      timer = undefined;
    }
  }
  function up() {
    clearTimeout(timer);
    timer = undefined;
  }
  function click(e: MouseEvent) {
    if (longPressed) {
      longPressed = false;
      return;
    }
    if (e.ctrlKey || e.metaKey || e.shiftKey || selecting) ontoggle();
    else onopen();
  }
  function ctx(e: MouseEvent) {
    e.preventDefault();
    onmenu(e.clientX, e.clientY);
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      onopen();
    } else if (e.key === ' ') {
      e.preventDefault();
      ontoggle();
    }
  }
  const meta = $derived(entry.isDir ? formatDate(entry.mtime) : `${formatSize(entry.size)} · ${formatDate(entry.mtime)}`);
</script>

{#if grid}
  <div class="tile" class:sel={selected} role="option" aria-selected={selected} tabindex="0" onclick={click} oncontextmenu={ctx} onkeydown={key} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} data-kind={fileKind(entry.name, entry.isDir)}>
    <Thumb {entry} />
    {#if selected}<span class="tcheck"><Icon name="check" size={16} /></span>{/if}
    <span class="tname">{entry.name}</span>
    <span class="tmeta num">{entry.isDir ? '' : formatSize(entry.size)}</span>
  </div>
{:else}
  <div class="row" class:sel={selected} role="option" aria-selected={selected} tabindex="0" onclick={click} oncontextmenu={ctx} onkeydown={key} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
    <span class="lead-wrap">
      {#if selected}
        <span class="lead"><span class="tick"><Icon name="check" size={20} /></span></span>
      {:else}
        <Thumb {entry} />
      {/if}
    </span>
    <span class="cell">
      <span class="name">{entry.name}</span>
      <span class="meta num">{meta}</span>
    </span>
    <span class="when num">{formatDate(entry.mtime)}</span>
    <span class="sizecol num">{entry.isDir ? '' : formatSize(entry.size)}</span>
  </div>
{/if}
