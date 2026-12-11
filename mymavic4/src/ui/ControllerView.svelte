<script lang="ts">
  import { current } from '../lib/state.svelte';
  import { session } from '../lib/session.svelte';
  import { findController, adbTransport, mtpTransport, type ControllerState } from '../lib/adb';
  import { detectSlots, autoAssign, upload, restore, missionKmz, type Slot, type Assignment, type UploadRecord, type Transport, type Mission } from '../lib/engine';
  import { writeBackup, readBackup, isTauri } from '../lib/platform';
  import { claudeUploads } from '../lib/bridge';

  let { goto }: { goto: (tab: string) => void } = $props();
  const p = $derived(current());
  const plan = $derived(p && session.planFor === p.id ? session.plan : null);

  const MKEY = 'mm4-uploads';
  let manifest = $state<UploadRecord[]>(JSON.parse(localStorage.getItem(MKEY) || '[]'));
  // Loads made from Claude (MyMavic4 for Claude) are listed too, so they can be restored here.
  claudeUploads().then((extra) => {
    const seen = new Set(manifest.map((r) => `${r.uuid}|${r.at}`));
    const add = extra.filter((r) => !seen.has(`${r.uuid}|${r.at}`));
    if (add.length) manifest = [...manifest, ...add].sort((a, b) => a.at.localeCompare(b.at));
  });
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
  <h2>Load onto the RC Pro 2</h2>
  {#if !plan}
    <p>No plan yet. <button onclick={() => goto('plan')}>Plan the missions</button></p>
  {:else}
    <div class="seg">
      <button class:on={method === 'adb'} onclick={() => setMethod('adb')}>USB debugging (recommended)</button>
      <button class:on={method === 'mtp'} onclick={() => setMethod('mtp')}>Windows file transfer</button>
    </div>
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
    {#if !isTauri}<p class="warn caution">The controller connection works in the Windows app.</p>{/if}
    <div class="row"><button class="primary" disabled={working} onclick={detect}>Detect controller</button></div>

    {#if method === 'mtp' && mtpDevices.length}<p class="good">Seen by Windows: {mtpDevices.join(' · ')}</p>{/if}
    {#if method === 'adb' && ctl}
      {#if ctl.state === 'no-adb'}<div class="warn danger">The controller tool could not start: {ctl.detail}</div>
      {:else if ctl.state === 'none'}<div class="warn caution">No controller found. Check the cable, unlock the screen, and make sure <b>USB debugging</b> is on: Settings → About → tap the build number 7 times → Developer options → USB debugging. If it still isn't seen, Windows may need the Android USB driver (Device Manager shows the controller with a yellow mark).</div>
      {:else if ctl.state === 'unauthorized'}<div class="warn caution">The controller is asking for permission. Look at its screen, tick “Always allow from this computer” and press Allow, then Detect again.</div>
      {:else}
        <p class="good">Connected: {ctl.model} (Android {ctl.android}). {ctl.djiFly ? 'DJI Fly found.' : 'DJI Fly not found on this device!'}</p>
      {/if}
    {/if}

    {#if slots.length}
      <h3>Missions → placeholders</h3>
      <table>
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
      </table>
      <div class="row"><button class="primary" disabled={working} onclick={go}>Back up and load {ids.filter((i) => chosen[i] && pick[i]).length} mission(s)</button></div>
    {/if}

    {#if error}<div class="warn danger">{error}</div>{/if}
    {#if log.length}<pre class="log">{log.join('\n')}</pre>{/if}

    {#if manifest.length}
      <h3>Loaded before (with backups)</h3>
      <table>
        <thead><tr><th>When</th><th>Mission</th><th>Placeholder</th><th></th></tr></thead>
        <tbody>
          {#each [...manifest].reverse().slice(0, 30) as r}
            <tr><td>{new Date(r.at).toLocaleString()}</td><td>{r.missionId}</td><td>{r.uuid.slice(0, 8)}</td>
              <td><button disabled={working || !slots.some((s) => s.uuid === r.uuid)} onclick={() => undo(r)}>Restore original</button></td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/if}
</div>

<style>
  .seg { max-width: 560px; margin: 6px 0 10px; }
  .steps li { margin: 4px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; margin: 8px 0; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  .log { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 10px; font-size: 13px; white-space: pre-wrap; }
</style>
