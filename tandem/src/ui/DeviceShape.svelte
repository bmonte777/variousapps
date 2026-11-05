<script lang="ts">
  // The device drawn at its real screen proportions (a tall phone, a wide tablet).
  import { app, isTablet } from '../lib/state.svelte';
  let { serial, live = false }: { serial: string; live?: boolean } = $props();

  const dims = $derived.by(() => {
    const s = app.infos[serial]?.screen;
    let [w, h] = (s ?? '1080x2400').split('x').map(Number);
    if (!w || !h) [w, h] = [1080, 2400];
    const tablet = isTablet(serial);
    // Tablets shown landscape, phones portrait.
    const long = Math.max(w, h);
    const short = Math.min(w, h);
    return tablet ? { w: long, h: short } : { w: short, h: long };
  });
  const box = 120;
  const scale = $derived(Math.min(box / dims.w, box / dims.h));
  const W = $derived(Math.round(dims.w * scale));
  const H = $derived(Math.round(dims.h * scale));
  const battery = $derived(app.infos[serial]?.battery ?? null);
</script>

<div class="wrap" aria-hidden="true">
  <div class="device" class:live style:width="{W}px" style:height="{H}px">
    <div class="screen">
      {#if battery !== null}
        <span class="level" style:height="{battery}%"></span>
      {/if}
    </div>
  </div>
</div>

<style>
  .wrap {
    width: 132px;
    height: 124px;
    display: grid;
    place-items: center;
  }
  .device {
    border-radius: 12px;
    padding: 5px;
    background: var(--text);
    box-shadow: var(--shadow);
  }
  .screen {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 8px;
    overflow: hidden;
    background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 70%, var(--surface)), color-mix(in srgb, var(--accent) 35%, var(--text)));
  }
  .level {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--surface) 22%, transparent);
    border-top: 1px solid color-mix(in srgb, var(--surface) 60%, transparent);
  }
  .live .screen {
    outline: 2px solid var(--ok);
    outline-offset: 3px;
  }
</style>
