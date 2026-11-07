<script lang="ts">
  // Windows: one of these covers each screen with the frozen capture while an area is picked.
  import { onMount } from 'svelte';
  import { invoke, convertFileSrc } from '@tauri-apps/api/core';
  import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import RegionPicker from './RegionPicker.svelte';
  import { settings, reloadSettings } from '../lib/settings.svelte';

  interface Info {
    index: number;
    path: string;
    width: number;
    height: number;
    scale: number;
    windows: { x: number; y: number; w: number; h: number; title: string; app: string }[];
    total: number;
  }

  let { index }: { index: number } = $props();
  let info = $state<Info | null>(null);
  let src = $state('');
  let session = $state(0);
  let busy = false;

  async function open() {
    reloadSettings();
    const i = await invoke<Info | null>('overlay_info', { index });
    if (!i) return;
    busy = false;
    info = i;
    session++;
    src = convertFileSrc(i.path) + `?t=${Date.now()}`;
    const img = new Image();
    img.src = src;
    try {
      await img.decode();
    } catch {
      /* show anyway */
    }
    const w = getCurrentWindow();
    await w.show();
    await w.setFocus();
  }

  async function done(r: { x: number; y: number; w: number; h: number }) {
    if (busy) return;
    busy = true;
    info = null;
    try {
      await invoke('capture_finish', { index, x: r.x, y: r.y, w: r.w, h: r.h });
    } catch {
      await invoke('capture_cancel');
    }
  }

  async function cancel() {
    if (busy) return;
    busy = true;
    info = null;
    await invoke('capture_cancel');
  }

  onMount(() => {
    open();
    const un = getCurrentWebviewWindow().listen('overlay-open', () => open());
    return () => {
      un.then((f) => f());
    };
  });
</script>

{#if info}
  {#key session}
    <RegionPicker
      {src}
      imgW={info.width}
      imgH={info.height}
      windows={info.windows}
      confirm={settings.pickerConfirm}
      loupe={settings.showLoupe}
      onDone={done}
      onCancel={cancel}
    />
  {/key}
{/if}
