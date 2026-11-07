<script lang="ts">
  import type { Phase } from '../lib/flight';
  import { clock } from '../lib/flight';
  let { phases, t0, t1, t, current, onseek, events }: {
    phases: (Phase & { flightId: string })[]; t0: number; t1: number; t: number; current: string;
    onseek: (t: number) => void; events: { t: number; label: string }[];
  } = $props();

  let bar: HTMLDivElement;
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
</script>

<div class="tl">
  <div
    class="bar" bind:this={bar} role="slider" tabindex="0" aria-label="Timeline" aria-valuemin={t0} aria-valuemax={t1} aria-valuenow={t}
    aria-valuetext={clock(t)}
    onpointerdown={down} onpointermove={move} onpointerup={up} onpointerleave={() => (hoverT = null)}
  >
    {#each phases as p (p.id)}
      <div
        class="seg {p.type}" class:cur={p.id === current} class:b={p.flightId === 'B'}
        style="left:{pos(p.t_start)}%;width:{pos(p.t_end) - pos(p.t_start)}%"
      >{#if pos(p.t_end) - pos(p.t_start) > 2.6}<span>{p.id}</span>{/if}</div>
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
  .bar { position: relative; height: 26px; border-radius: 6px; background: var(--well); border: 1px solid var(--line); cursor: pointer; touch-action: none; }
  .seg { position: absolute; top: 3px; bottom: 3px; border-radius: 3px; overflow: hidden; display: flex; align-items: center; justify-content: center; opacity: 0.8;
    font: 600 9px var(--mono); color: #0b1013; box-shadow: inset -1px 0 0 rgba(0,0,0,0.35); }
  .seg span { pointer-events: none; }
  .seg.shot { background: var(--shot); }
  .seg.stills { background: var(--stills); }
  .seg.reposition, .seg.transit, .seg.return { background: var(--move); }
  .seg.preflight, .seg.takeoff, .seg.landing, .seg.battery { background: var(--ground); }
  .seg.cur { opacity: 1; outline: 2px solid var(--fg); outline-offset: 0; z-index: 1; }
  .ev { position: absolute; top: -4px; width: 2px; height: 6px; background: var(--fg); transform: translateX(-1px); opacity: 0.7; }
  .head { position: absolute; top: -5px; bottom: -5px; width: 2px; background: var(--rec); transform: translateX(-1px); z-index: 2; box-shadow: 0 0 0 1px rgba(0,0,0,0.4); }
  .tip { position: absolute; bottom: 32px; transform: translateX(-50%); white-space: nowrap; background: var(--panel-solid); color: var(--fg); border: 1px solid var(--line);
    border-radius: 5px; padding: 3px 7px; font: 500 11px var(--ui); pointer-events: none; z-index: 5; }
  .ticks { display: flex; justify-content: space-between; font: 500 10px var(--mono); color: var(--muted); margin-top: 3px; }
</style>
