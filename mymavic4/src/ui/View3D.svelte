<script lang="ts">
  import Icon from './Icon.svelte';
  /* eslint-disable @typescript-eslint/no-explicit-any */
  import { onDestroy } from 'svelte';
  import { current, settings } from '../lib/state.svelte';
  import { session } from '../lib/session.svelte';
  import { LocalFrame, centroid, radiusFrom, type Mission, type Waypoint } from '../lib/engine';
  import { missionColor } from '../lib/colors';

  let { goto }: { goto: (tab: string) => void } = $props();
  const p = $derived(current());
  const plan = $derived(p && session.planFor === p.id ? session.plan : null);

  let host: HTMLDivElement | undefined = $state();
  let map3d: any = null;
  let lib: any = null;
  let status = $state('');
  let loading = $state(false);
  let drawn: any[] = [];
  let labels = $state(false);
  let wpMission = $state('');
  let wpIndex = $state(1);
  let showPoints = $state(true);

  const W = window as any;

  function loadGoogle(key: string): Promise<any> {
    if (W.google?.maps?.importLibrary) return Promise.resolve(W.google.maps);
    return new Promise((resolve, reject) => {
      W.__mm4gmaps = () => resolve(W.google.maps);
      W.gm_authFailure = () => { status = 'Google refused the key. In Google Cloud, check that “Maps JavaScript API” is enabled for this key and that billing is set up.'; };
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=__mm4gmaps`;
      s.async = true;
      s.onerror = () => reject(new Error('Could not load Google Maps (no internet?).'));
      document.head.appendChild(s);
    });
  }

  const frame = $derived(plan ? new LocalFrame(plan.origin) : p?.origin ? new LocalFrame(p.origin) : null);
  const ground = $derived(plan ? plan.takeoff.ground : p?.takeoff?.ground ?? p?.subject?.ground ?? 0);
  const subjectXY = $derived(plan?.subject?.poly ?? (p?.subject && frame ? p.subject.polyLL.map((q) => frame!.toXY(q)) : null));
  const focus = $derived.by(() => {
    if (!frame) return null;
    if (subjectXY?.length) { const c = centroid(subjectXY); return { c, r: radiusFrom(c, subjectXY) }; }
    if (plan) {
      const pts = plan.missions.flatMap((m) => m.wps);
      const c = { x: pts.reduce((a, w) => a + w.x, 0) / pts.length, y: pts.reduce((a, w) => a + w.y, 0) / pts.length };
      return { c, r: Math.max(...pts.map((w) => Math.hypot(w.x - c.x, w.y - c.y))) / 2 };
    }
    return { c: { x: 0, y: 0 }, r: 60 };
  });

  function ll(x: number, y: number, alt: number) { const q = frame!.toLL({ x, y }); return { lat: q.lat, lng: q.lon, altitude: alt }; }

  async function init() {
    if (!settings.googleKey || !host || !frame || map3d) return;
    loading = true; status = '';
    try {
      const gm = await loadGoogle(settings.googleKey);
      lib = await gm.importLibrary('maps3d');
      const f = focus!;
      map3d = new lib.Map3DElement({
        center: ll(f.c.x, f.c.y, ground + 10), range: Math.max(250, f.r * 5 + 150), tilt: 60, heading: 20,
        mode: labels ? 'HYBRID' : 'SATELLITE',
      });
      map3d.style.width = '100%'; map3d.style.height = '100%';
      host.appendChild(map3d);
      draw();
    } catch (e) {
      status = (e as Error).message ?? String(e);
    }
    loading = false;
  }

  function clear() { for (const d of drawn) d.remove?.(); drawn = []; }

  function draw() {
    if (!map3d || !lib || !frame) return;
    clear();
    const add = (el: any) => { map3d.append(el); drawn.push(el); };
    if (plan) {
      const ms = plan.missions.filter((m) => session.visible[m.id] ?? /^(S|A|K|F|P|G|T0)/.test(m.id));
      for (const m of ms) {
        add(new lib.Polyline3DElement({
          coordinates: m.wps.map((w) => ll(w.x, w.y, ground + w.h)), strokeColor: missionColor(m.id), strokeWidth: 3,
          altitudeMode: 'ABSOLUTE', drawsOccludedSegments: true,
        }));
      }
      const sel = plan.missions.find((m) => m.id === wpMission);
      if (sel && showPoints && sel.wps.length <= 220) {
        sel.wps.forEach((w, i) => add(new lib.Marker3DElement({ position: ll(w.x, w.y, ground + w.h), altitudeMode: 'ABSOLUTE', label: String(i + 1), sizePreserved: true, drawsWhenOccluded: true })));
      }
      const t = plan.takeoff.pos;
      add(new lib.Marker3DElement({ position: ll(t.x, t.y, ground + 2), altitudeMode: 'ABSOLUTE', label: 'Take-off', extruded: true, sizePreserved: true }));
      // Weak spots from the splat coverage check (red: not seen, amber: thin).
      const st = session.coverage;
      if (st && session.showCoverage && st.planCreated === plan.createdAt) {
        const weak = st.result.samples.map((smp, i) => ({ smp, c: st.result.cls[i] })).filter((q) => q.c !== 'good');
        weak.sort((a, b) => (a.c === b.c ? 0 : a.c === 'none' ? -1 : 1));
        for (const { smp, c } of weak.slice(0, 450)) {
          const pts = smp.kind === 'wall' ? [ll(smp.x, smp.y, smp.z - 0.6), ll(smp.x, smp.y, smp.z + 0.6)] : [ll(smp.x - 0.6, smp.y, smp.z + 0.2), ll(smp.x + 0.6, smp.y, smp.z + 0.2)];
          add(new lib.Polyline3DElement({ coordinates: pts, strokeColor: c === 'none' ? '#fa5252' : '#fab005', strokeWidth: 7, altitudeMode: 'ABSOLUTE', drawsOccludedSegments: false }));
        }
      }
    } else if (p?.takeoff && frame) {
      const t = frame.toXY(p.takeoff.pos);
      add(new lib.Marker3DElement({ position: ll(t.x, t.y, ground + 2), altitudeMode: 'ABSOLUTE', label: 'Take-off', extruded: true, sizePreserved: true }));
    }
  }

  function overview() {
    if (!map3d || !focus) return;
    map3d.flyCameraTo({ endCamera: { center: ll(focus.c.x, focus.c.y, ground + 10), range: Math.max(250, focus.r * 5 + 150), tilt: 60, heading: 20 }, durationMillis: 1500 });
  }
  function orbit() {
    if (!map3d || !focus) return;
    map3d.flyCameraAround({ camera: { center: ll(focus.c.x, focus.c.y, ground + 10), range: Math.max(200, focus.r * 4 + 120), tilt: 62, heading: 0 }, durationMillis: 40000, rounds: 1 });
  }
  function fromTakeoff() {
    if (!map3d || !focus || !plan) return;
    const t = plan.takeoff.pos, c = focus.c;
    const d = Math.hypot(c.x - t.x, c.y - t.y);
    const head = (Math.atan2(c.x - t.x, c.y - t.y) * 180) / Math.PI;
    map3d.flyCameraTo({ endCamera: { center: ll(c.x, c.y, ground + 5), range: d + 2, tilt: 86, heading: head }, durationMillis: 1500 });
  }

  /** Put the camera where the drone will be at a waypoint, looking where its camera looks. */
  function droneView(m: Mission, i: number) {
    if (!map3d) return;
    const w: Waypoint = m.wps[Math.max(0, Math.min(m.wps.length - 1, i))];
    const pitch = Math.max(-89.5, Math.min(0, w.pitch));
    const R = 40, h = (w.head * Math.PI) / 180, pr = (pitch * Math.PI) / 180;
    const cx = w.x + R * Math.cos(pr) * Math.sin(h), cy = w.y + R * Math.cos(pr) * Math.cos(h);
    const alt = ground + w.h + R * Math.sin(pr);
    map3d.flyCameraTo({ endCamera: { center: ll(cx, cy, alt), range: R, tilt: 90 + pitch, heading: w.head }, durationMillis: 900 });
  }
  const selM = $derived(plan?.missions.find((m) => m.id === wpMission) ?? null);
  function step(d: number) { if (!selM) return; wpIndex = Math.max(1, Math.min(selM.wps.length, wpIndex + d)); droneView(selM, wpIndex - 1); }

  $effect(() => { if (host && settings.googleKey && frame && !map3d) init(); });
  $effect(() => { void session.visible; void wpMission; void showPoints; void plan; void session.coverage; void session.showCoverage; if (map3d) draw(); });
  $effect(() => { if (map3d) map3d.mode = labels ? 'HYBRID' : 'SATELLITE'; });
  onDestroy(() => { clear(); map3d?.remove(); map3d = null; });
</script>

<div class="v3d">
  <div class="host" bind:this={host}></div>
  <aside class="panel float">
    <h3>3D view</h3>
    {#if !settings.googleKey}
      <p>This page shows Google's photorealistic 3D city and landscape with your flight paths drawn in the air.</p>
      <p class="small">It needs a Google Maps key with <b>Maps JavaScript API</b> turned on. Add it in Settings.</p>
      <button class="primary" onclick={() => goto('settings')}>Open Settings</button>
    {:else if !frame}
      <p>Choose a place on the Plan page first.</p>
      <button onclick={() => goto('plan')}>Plan</button>
    {:else}
      {#if loading}<div class="muted small">Loading Google 3D…</div>{/if}
      {#if status}<div class="warn caution">{status}</div>{/if}
      <div class="row wrap">
        <button onclick={overview}>Overview</button>
        <button onclick={orbit}>Orbit</button>
        <button disabled={!plan} onclick={fromTakeoff}>From take-off</button>
      </div>
      <label class="inline"><input type="checkbox" bind:checked={labels} /> Names and roads</label>
      {#if plan}
        <div class="sub">Missions shown</div>
        {#each plan.missions as m}
          <label class="mission"><input type="checkbox" checked={session.visible[m.id] ?? /^(S|A|K|F|P|G|T0)/.test(m.id)} onchange={(e) => (session.visible[m.id] = (e.target as HTMLInputElement).checked)} />
            <span class="dot" style:background={missionColor(m.id)}></span><b>{m.id}</b> <span class="small">{m.name}</span></label>
        {/each}
        <div class="sub">Drone's-eye view</div>
        <div class="muted small">See roughly what the camera sees at each waypoint (wide camera, heading and gimbal angle).</div>
        <label>Mission
          <select bind:value={wpMission} onchange={() => { wpIndex = 1; if (selM) droneView(selM, 0); }}>
            <option value="">— choose —</option>
            {#each plan.missions as m}<option value={m.id}>{m.id} · {m.wps.length} points</option>{/each}
          </select></label>
        {#if selM}
          <label class="inline"><input type="checkbox" bind:checked={showPoints} /> Show numbered points</label>
          <div class="row">
            <button class="icon step" title="Previous point" aria-label="Previous point" onclick={() => step(-1)}><Icon name="chevronLeft" /></button>
            <label class="inline">Point <input class="num" type="number" min="1" max={selM.wps.length} bind:value={wpIndex} onchange={() => droneView(selM!, wpIndex - 1)} /> of {selM.wps.length}</label>
            <button class="icon step" title="Next point" aria-label="Next point" onclick={() => step(1)}><Icon name="chevronRight" /></button>
          </div>
          {@const w = selM.wps[Math.max(0, wpIndex - 1)]}
          {#if w}<div class="muted small">{w.tag} · {w.h} m above take-off · gimbal {w.pitch}° · heading {Math.round(w.head)}°</div>{/if}
        {/if}
      {:else}
        <p class="muted small">Plan the missions to see the flight paths here.</p>
      {/if}
      {#if session.coverage && plan && session.coverage.planCreated === plan.createdAt}
        <label class="inline"><input type="checkbox" bind:checked={session.showCoverage} /> Show weak spots from the coverage check (red: not seen, amber: thin)</label>
      {/if}
      <p class="muted small">Heights are drawn above sea level from the take-off ground ({ground.toFixed(1)} m). 3D detail depends on Google's coverage; towns and cities are best.</p>
    {/if}
  </aside>
</div>

<style>
  .v3d { position: absolute; inset: 0; background: var(--bg); }
  .host { position: absolute; inset: 0; }
  .panel {
    position: absolute; z-index: 5; top: var(--top-h); right: var(--gap); max-height: calc(100% - 2 * var(--gap) - var(--safe-bottom));
    width: clamp(320px, 28vw, 380px); overflow-y: auto; padding: 0 16px 16px; border-radius: var(--r-lg);
    display: grid; gap: 10px; align-content: start;
  }
  .panel > h3:first-child {
    margin: 0 -16px 4px; padding: 0 16px; min-height: 46px; display: flex; align-items: center;
    font-size: 15px; font-weight: 650; background: var(--panel-2); border-bottom: 1px solid var(--line);
    position: sticky; top: 0; z-index: 1;
  }
  .sub { font-size: var(--fs-sm); font-weight: 620; color: var(--ink-2); margin-top: 8px; padding-top: 12px; border-top: 1px solid var(--line); }
  .mission { display: flex; gap: 8px; align-items: center; font-size: var(--fs-md); color: var(--ink); font-weight: 450; }
  .step { border-color: var(--line-strong); background: var(--raised); color: var(--ink); }
  @media (orientation: portrait) and (max-width: 1200px), (max-width: 760px) {
    .panel { top: auto; bottom: calc(var(--gap) + var(--safe-bottom)); left: var(--gap); width: auto; max-height: 46%; }
  }
</style>
