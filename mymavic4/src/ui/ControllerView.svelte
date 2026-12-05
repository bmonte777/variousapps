<script lang="ts">
  import { current } from '../lib/state.svelte';
  import { session } from '../lib/session.svelte';
  import { findController, adbTransport, mtpTransport, type ControllerState } from '../lib/adb';
  import { detectSlots, autoAssign, upload, restore, missionKmz, type Slot, type Assignment, type UploadRecord, type Transport, type Mission } from '../lib/engine';
  import { writeBackup, readBackup, isTauri } from '../lib/platform';

  let { goto }: { goto: (tab: string) => void } = $props();
  const p = $derived(current());
  const plan = $derived(p && session.planFor === p.id ? session.plan : null);

  const MKEY = 'mm4-uploads';
  let manifest = $state<UploadRecord[]>(JSON.parse(localStorage.getItem(MKEY) || '[]'));
  let ctl = $state<ControllerState | null>(null);
  let slots = $state<Slot[]>([]);
  let pick = $state<Record<string, string>>({});
  let chosen = $state<Record<string, boolean>>({});
  let log = $state<string[]>([]);
  let working = $state(false);
  let error = $state('');

  let method = $state<'adb' | 'mtp'>((localStorage.getItem('mm4-method') as 'adb' | 'mtp') || 'adb');
  let transport = $state<Transport | null>(null);
  let mtpDevices = $state<string[]>([]);
  const all = $derived<Mission[]>(plan ? [...plan.missions, ...session.extra] : []);
  const ids = $derived(all.map((m) => m.id));
  const connected = $derived(method === 'adb' ? ctl?.state === 'ready' : !!transport);
  function setMethod(m: 'adb' | 'mtp') { method = m; localStorage.setItem('mm4-method', m); ctl = null; transport = null; slots = []; error = ''; }
  $effect(() => { for (const id of ids) if (chosen[id] === undefined) chosen[id] = true; });

  async function detect() {
    error = ''; working = true; slots = []; transport = null;
    try {
      if (method === 'adb') {
        ctl = await findController();
        if (ctl.state === 'ready') transport = adbTransport(ctl.serial, ctl.packages);
      } else {
        const t = mtpTransport();
        mtpDevices = await t.devices();
        if (mtpDevices.length) transport = t;
        else error = 'Windows does not see the controller as a device. On the controller, pull down the notification shade, tap the USB notification and choose “File transfer”. Also check that DJI Fly has saved at least one waypoint mission.';
      }
      if (transport) {
        slots = await detectSlots(transport, manifest);
        const { assignments } = autoAssign(ids.filter((i) => chosen[i]), slots);
        pick = Object.fromEntries(assignments.map((a) => [a.missionId, a.slot.uuid]));
      }
    } catch (e) { error = (e as Error).message ?? String(e); }
    working = false;
  }

  async function go() {
    if (!plan || !transport) return;
    const assignments: Assignment[] = ids.filter((i) => chosen[i] && pick[i]).map((i) => ({ missionId: i, slot: slots.find((s) => s.uuid === pick[i])! }));
    const uuids = assignments.map((a) => a.slot.uuid);
    if (new Set(uuids).size !== uuids.length) { error = 'Two missions are paired with the same placeholder.'; return; }
    working = true; error = ''; log = [];
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const res = await upload(transport, assignments, {
      build: (id, header) => missionKmz(plan, all.find((m) => m.id === id)!, header),
      saveBackup: (slot, data) => writeBackup(`${stamp}_${slot.uuid}.kmz`, data),
      progress: (m) => (log = [...log, m]),
    });
    manifest = [...manifest, ...res.records];
    localStorage.setItem(MKEY, JSON.stringify(manifest));
    if (res.errors.length) error = res.errors.join(' · ');
    log = [...log, res.ok ? `Done. ${res.records.length} mission(s) loaded${res.restarted ? ' and DJI Fly restarted' : ''}.` : 'Finished with problems — see above.'];
    if (res.ok && method === 'mtp') log = [...log, 'Now close DJI Fly completely on the controller (swipe it away from the recent apps) and open it again, so it reads the new files.'];
    working = false;
    await detect();
  }

  async function undo(r: UploadRecord) {
    if (!transport) return;
    const slot = slots.find((s) => s.uuid === r.uuid);
    if (!slot) { error = 'That placeholder is no longer on the controller.'; return; }
    working = true;
    try { await restore(transport, slot, await readBackup(r.backup)); log = [...log, `Restored the original placeholder for ${r.missionId}.`]; }
    catch (e) { error = (e as Error).message; }
    working = false;
    await detect();
  }

  const when = (s: number) => new Date(s * 1000).toLocaleString();
</script>

<div class="page">
  <div class="pagehead"><h2>Load onto the RC Pro 2</h2></div>
  {#if !plan}
    <div class="panel empty"><p>No plan yet.</p><button class="primary" onclick={() => goto('plan')}>Plan the missions</button></div>
  {:else}
    <div class="seg">
      <button class:on={method === 'adb'} onclick={() => setMethod('adb')}>USB debugging (recommended)</button>
      <button class:on={method === 'mtp'} onclick={() => setMethod('mtp')}>Windows file transfer</button>
    </div>
    <div class="panel setup">
    <ol class="steps">
      <li>In DJI Fly, save one simple 2-point waypoint mission for <b>each</b> file you want to load, in this order: <b>{ids.filter((i) => chosen[i]).join(', ')}</b>.</li>
      <li>Connect the controller to this PC with a USB-C cable and unlock its screen.</li>
      {#if method === 'adb'}
        <li>Press <b>Detect controller</b>. The first time, tick “Always allow from this computer” on the controller.</li>
      {:else}
        <li>On the controller, pull down from the top, tap the USB notification and choose <b>File transfer</b>.</li>
        <li><b>Close DJI Fly</b> on the controller before loading, then press <b>Detect controller</b>.</li>
      {/if}
    </ol>
    {#if method === 'mtp'}<p class="muted small">Use this when USB debugging is not available. In this mode the app cannot close and reopen DJI Fly for you — it reminds you when to do it.</p>{/if}
    {#if !isTauri}<div class="warn caution">The controller connection works in the Windows app.</div>{/if}
    <div class="row"><button class="primary" disabled={working} onclick={detect}>Detect controller</button></div>
    </div>

    {#if method === 'mtp' && mtpDevices.length}<div class="warn info">Seen by Windows: {mtpDevices.join(' · ')}</div>{/if}
    {#if method === 'adb' && ctl}
      {#if ctl.state === 'no-adb'}<div class="warn danger">The controller tool could not start: {ctl.detail}</div>
      {:else if ctl.state === 'none'}<div class="warn caution">No controller found. Check the cable, unlock the screen, and make sure <b>USB debugging</b> is on: Settings → About → tap the build number 7 times → Developer options → USB debugging. If it still isn't seen, Windows may need the Android USB driver (Device Manager shows the controller with a yellow mark).</div>
      {:else if ctl.state === 'unauthorized'}<div class="warn caution">The controller is asking for permission. Look at its screen, tick “Always allow from this computer” and press Allow, then Detect again.</div>
      {:else}
        <div class="warn {ctl.djiFly ? 'info' : 'caution'}">Connected: {ctl.model} (Android {ctl.android}). {ctl.djiFly ? 'DJI Fly found.' : 'DJI Fly not found on this device!'}</div>
      {/if}
    {/if}

    {#if slots.length}
      <h3>Missions → placeholders</h3>
      <div class="tablewrap"><table>
        <thead><tr><th>Load</th><th>Mission</th><th>Placeholder on the controller</th></tr></thead>
        <tbody>
          {#each all as m}
            <tr>
              <td><input type="checkbox" bind:checked={chosen[m.id]} /></td>
              <td><b>{m.id}</b> {m.name} <span class="muted small">({m.wps.length} pts)</span></td>
              <td>
                <select bind:value={pick[m.id]} disabled={!chosen[m.id]}>
                  <option value={undefined}>— none —</option>
                  {#each slots as s}<option value={s.uuid}>{when(s.mtime)} · {s.waypoints ?? '?'} pts{s.ours ? ` · now ${s.ours}` : s.placeholder ? ' · placeholder' : ''} · {s.uuid.slice(0, 8)}</option>{/each}
                </select>
              </td>
            </tr>
          {/each}
        </tbody>
      </table></div>
      <div class="row"><button class="primary" disabled={working} onclick={go}>Back up and load {ids.filter((i) => chosen[i] && pick[i]).length} mission(s)</button></div>
    {/if}

    {#if error}<div class="warn danger">{error}</div>{/if}
    {#if log.length}<pre class="log">{log.join('\n')}</pre>{/if}

    {#if manifest.length}
      <h3>Loaded before (with backups)</h3>
      <div class="tablewrap"><table>
        <thead><tr><th>When</th><th>Mission</th><th>Placeholder</th><th></th></tr></thead>
        <tbody>
          {#each [...manifest].reverse().slice(0, 30) as r}
            <tr><td>{new Date(r.at).toLocaleString()}</td><td>{r.missionId}</td><td>{r.uuid.slice(0, 8)}</td>
              <td><button disabled={working || !slots.some((s) => s.uuid === r.uuid)} onclick={() => undo(r)}>Restore original</button></td></tr>
          {/each}
        </tbody>
      </table></div>
    {/if}
  {/if}
</div>

<style>
  .empty { display: grid; justify-items: start; gap: 4px; max-width: 560px; margin-top: 12px; }
  .seg { max-width: 560px; margin: 14px 0 12px; }
  .setup { display: grid; gap: 12px; max-width: 860px; }
  .steps { margin: 0; padding: 0; list-style: none; counter-reset: step; display: grid; gap: 10px; }
  .steps li { counter-increment: step; position: relative; padding-left: 34px; min-height: 22px; line-height: 1.5; }
  .steps li::before {
    content: counter(step); position: absolute; left: 0; top: 0; width: 22px; height: 22px; border-radius: var(--r-sm); display: grid; place-items: center;
    font-size: var(--fs-xs); font-weight: 650; color: var(--accent-ink); background: var(--accent-soft); border: 1px solid var(--accent-line);
  }
  .setup p { margin: 0; }
  .warn { margin: 10px 0; max-width: 860px; }
  td select { min-width: 280px; }
  .log {
    background: var(--panel-2); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 12px 14px; margin: 12px 0;
    font: 500 12px/1.55 ui-monospace, 'Cascadia Mono', Consolas, monospace; white-space: pre-wrap; color: var(--ink-2); max-height: 320px; overflow: auto;
  }
</style>
