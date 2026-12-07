<script lang="ts">
  import type { Phase } from '../lib/flight';
  import { clock } from '../lib/flight';
  let { phases, t0, t1, t, current, onseek, events }: {
    phases: (Phase & { flightId: string })[]; t0: number; t1: number; t: number; current: string;
    onseek: (t: number) => void; events: { t: number; label: string }[];
  } = $props();

  let bar: HTMLDivElement;
  let barW = $state(0);
  let hoverT: number | null = $state(null);
  let hoverX = $state(0);
  const pos = (v: number) => ((v - t0) / (t1 - t0)) * 100;
  function tAt(e: PointerEvent) {
    const r = bar.getBoundingClientRect();
    return t0 + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (t1 - t0);
  }
  let dragging = false;
  function down(e: PointerEvent) { dragging = true; bar.setPointerCapture(e.pointerId); onseek(tAt(e)); }
  function move(e: PointerEvent) {
    const r = bar.getBoundingClientRect(); hoverX = e.clientX - r.left; hoverT = tAt(e);
    if (dragging) onseek(hoverT);
  }
  function up() { dragging = false; }
  let hoverPhase = $derived(hoverT === null ? null : phases.find((p) => hoverT! >= p.t_start && hoverT! <= p.t_end) ?? null);
  // the kind of phase is carried by how much white it holds: video full, stills hatched, moves faint, ground fainter
  const kind = (type: string) => (type === 'shot' ? 'shot' : type === 'stills' ? 'stills' : ['reposition', 'transit', 'return'].includes(type) ? 'move' : 'ground');
</script>

<div class="tl">
  <div
    class="bar" bind:this={bar} bind:clientWidth={barW} role="slider" tabindex="0" aria-label="Timeline" aria-valuemin={t0} aria-valuemax={t1} aria-valuenow={t}
    aria-valuetext={clock(t)}
    onpointerdown={down} onpointermove={move} onpointerup={up} onpointerleave={() => (hoverT = null)}
  >
    {#each phases as p (p.id)}
      <div
        class="seg {kind(p.type)}" class:cur={p.id === current}
        style="left:{pos(p.t_start)}%;width:{pos(p.t_end) - pos(p.t_start)}%"
      >{#if ((pos(p.t_end) - pos(p.t_start)) / 100) * barW >= 30}<span>{p.id}</span>{/if}</div>
    {/each}
    {#each events as ev}
      <div class="ev" style="left:{pos(ev.t)}%" title={ev.label}></div>
    {/each}
    <div class="head" style="left:{pos(t)}%"></div>
    {#if hoverT !== null}
      <div class="tip" style="left:{hoverX}px">{clock(hoverT)}{#if hoverPhase} · {hoverPhase.id} {hoverPhase.name}{/if}</div>
    {/if}
  </div>
  <div class="ticks">
    <span>{clock(t0)}</span>
    <span>{clock((t0 + t1) / 2)}</span>
    <span>{clock(t1)}</span>
  </div>
</div>

<style>
  .tl { width: 100%; user-select: none; }
  .bar { position: relative; height: 24px; cursor: pointer; touch-action: none; }
  .seg { position: absolute; top: 2px; bottom: 2px; overflow: hidden; display: flex; align-items: center; justify-content: center;
    font: 600 10px var(--ui); color: var(--fg); border-right: 2px solid transparent; background-clip: padding-box; }
  .seg span { pointer-events: none; }
  .seg.shot { background-color: rgba(255, 255, 255, 0.9); color: var(--ink); }
  .seg.stills { background: repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.72) 0 3px, rgba(255, 255, 255, 0.28) 3px 6px) padding-box; color: var(--ink); }
  .seg.move { background-color: rgba(255, 255, 255, 0.3); }
  .seg.ground { background-color: rgba(255, 255, 255, 0.14); }
  .seg.cur { top: -2px; bottom: -2px; box-shadow: inset 0 0 0 2px var(--fg); }
  .seg.cur.shot, .seg.cur.stills { box-shadow: inset 0 0 0 2px var(--fg), inset 0 0 0 3px var(--ink); }
  .ev { position: absolute; top: -6px; width: 2px; height: 5px; background: var(--fg); transform: translateX(-1px); }
  .head { position: absolute; top: -7px; bottom: -7px; width: 3px; background: var(--fg); transform: translateX(-1.5px); z-index: 2; box-shadow: 0 0 0 1px var(--ink); border-radius: 2px; }
  .tip { position: absolute; bottom: 34px; transform: translateX(-50%); white-space: nowrap; background: var(--sheet); color: var(--fg); border: 1px solid var(--line);
    border-radius: 6px; padding: 4px 8px; font: 500 12px var(--ui); pointer-events: none; z-index: 5; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5); }
  .ticks { display: flex; justify-content: space-between; font: 500 11px var(--ui); color: var(--fg-3); margin-top: 5px; text-shadow: var(--shade); }
</style>
