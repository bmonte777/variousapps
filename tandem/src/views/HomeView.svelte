<script lang="ts">
  import { api } from '../lib/api';
  import { app, deviceName, isTablet, openTab, settings, toast } from '../lib/state.svelte';
  import { bytes } from '../lib/format';
  import Icon from '../ui/Icon.svelte';
  import SetupGuide from '../ui/SetupGuide.svelte';
  import DeviceShape from '../ui/DeviceShape.svelte';
  import { copyReport } from '../lib/report';

  let reporting = $state(false);
  async function report() {
    reporting = true;
    try {
      await copyReport();
      toast('Connection report copied — paste it into the chat with Claude', 'ok', { label: 'Open log folder', run: () => api.openLogFolder() });
    } catch (e) {
      toast(`Couldn't build the report: ${e}`, 'error');
    } finally {
      reporting = false;
    }
  }

  const ready = $derived(app.devices.filter((d) => d.state === 'device'));
  const waiting = $derived(app.devices.filter((d) => d.state !== 'device'));
  let restarting = $state(false);
  let editing = $state<string | null>(null);
  let nickDraft = $state('');
  let showGuide = $state(false);

  async function restart() {
    restarting = true;
    try {
      await api.restartAdb();
      toast('USB connection restarted', 'ok');
    } catch (e) {
      toast(String(e), 'error');
    } finally {
      restarting = false;
    }
  }

  function startRename(serial: string) {
    editing = serial;
    nickDraft = settings.nicknames[serial] ?? deviceName(serial);
  }
  function commitRename() {
    if (!editing) return;
    const v = nickDraft.trim();
    if (v) settings.nicknames[editing] = v;
    else delete settings.nicknames[editing];
    editing = null;
  }

  function stateText(state: string, serial = '') {
    if (serial === '(no serial number)')
      return 'Windows sees something on the USB port but can\'t read it, so this is a USB problem below Tandem. Plug the cable into a port on the back of the PC (directly on the motherboard, not the front panel, a hub or the monitor), and in Power Options turn off "USB selective suspend". If it stays like this, open Device Manager and look for "Unknown USB Device".';
    if (state === 'unauthorized') return 'Tap Allow on the device to let this PC connect. Tick "Always allow from this computer" so it won\'t ask again.';
    if (state === 'offline') return 'The device is connected but not answering. Unplug it and plug it back in.';
    if (state === 'no permissions') return 'Windows is blocking the USB connection. Try another USB port or cable.';
    if (state === 'recovery' || state === 'sideload' || state === 'bootloader') return `The device is in ${state} mode. Restart it normally to use Tandem.`;
    return `The device reports "${state}".`;
  }
  const isMirroring = (serial: string) => app.tabs.find((t) => t.serial === serial)?.session?.state === 'live';
</script>

<div class="home">
  <div class="inner">
    <header>
      <h1>{ready.length ? (ready.length === 1 ? 'One device connected' : `${ready.length} devices connected`) : 'Connect a phone or tablet'}</h1>
      <div class="head-actions">
        {#if ready.length}
          <button class="btn ghost" onclick={() => (showGuide = !showGuide)}>
            <Icon name="info" size={16} />{showGuide ? 'Hide setup help' : 'Setup help'}
          </button>
        {/if}
        <button class="btn ghost" onclick={report} disabled={reporting} title="Copies a report of this PC's USB link, drivers, devices and the log">
          <Icon name="doc" size={16} />{reporting ? 'Building report…' : 'Connection report'}
        </button>
        <button class="btn ghost" onclick={restart} disabled={restarting} title="Restarts adb, the USB link Tandem uses">
          <Icon name="refresh" size={16} />{restarting ? 'Restarting…' : 'Restart USB connection'}
        </button>
      </div>
    </header>

    {#if !app.engine.adbFound || !app.engine.serverFound}
      <div class="notice error">
        <Icon name="alert" />
        <p>Part of Tandem's engine is missing from its install folder. Download Tandem-Setup.exe again and reinstall.</p>
      </div>
    {/if}

    {#if app.foreignAdb.length}
      <div class="notice warn">
        <Icon name="alert" />
        <div>
          <p><strong>Another program's adb is running on this PC.</strong> It can take over the USB link and stop devices from connecting.</p>
          {#each app.foreignAdb as p}<p class="mono path">{p}</p>{/each}
          <p class="muted">Close that program (phone suites, Android Studio, other mirroring tools), or end <span class="mono">adb.exe</span> in Task Manager → Details, then choose Restart USB connection.</p>
        </div>
      </div>
    {/if}

    <ul class="devices">
      {#each ready as d (d.serial)}
        {@const info = app.infos[d.serial]}
        {@const used = info && info.storageTotal ? 1 - info.storageFree / info.storageTotal : 0}
        <li class="device">
          <DeviceShape serial={d.serial} live={isMirroring(d.serial)} />
          <div class="body">
            {#if editing === d.serial}
              <form onsubmit={(e) => { e.preventDefault(); commitRename(); }}>
                <!-- svelte-ignore a11y_autofocus -->
                <input type="text" bind:value={nickDraft} autofocus onblur={commitRename} aria-label="Device name" />
              </form>
            {:else}
              <h2>
                {deviceName(d.serial)}
                <button class="icon-btn rename" onclick={() => startRename(d.serial)} title="Rename"><Icon name="pencil" size={15} /></button>
              </h2>
            {/if}
            <dl class="facts">
              <div><dt>Android</dt><dd>{info?.android ?? '…'}</dd></div>
              <div>
                <dt>Battery</dt>
                <dd class="mono">
                  {info?.battery ?? '…'}%{#if info?.charging}<span class="charging"><Icon name="bolt" size={12} /></span>{/if}
                </dd>
              </div>
              <div class="storage">
                <dt>Storage</dt>
                <dd>
                  {#if info?.storageTotal}
                    <span class="mono">{bytes(info.storageFree)}</span> free of <span class="mono">{bytes(info.storageTotal)}</span>
                    <span class="bar"><span style:width="{Math.round(used * 100)}%"></span></span>
                  {:else}…{/if}
                </dd>
              </div>
              <div><dt>Screen</dt><dd class="mono">{info?.screen?.replace('x', ' × ') ?? '…'}</dd></div>
            </dl>
            {#if info?.xiaomi}
              <p class="hint">
                Xiaomi device: for clicks and typing from the PC, "USB debugging (Security settings)" must be on in Developer options.
              </p>
            {/if}
          </div>
          <div class="open">
            <button class="btn primary" onclick={() => openTab(d.serial, 'split', true)}><Icon name="split" size={16} />Mirror + files</button>
            <div class="row">
              <button class="btn" onclick={() => openTab(d.serial, 'screen', true)}><Icon name="mirror" size={16} />Mirror</button>
              <button class="btn" onclick={() => openTab(d.serial, 'files', false)}><Icon name="folder" size={16} />Files</button>
            </div>
          </div>
        </li>
      {/each}
      {#each waiting as d (d.serial)}
        <li class="device waiting">
          <div class="pending"><Icon name={d.state === 'unauthorized' ? 'phone' : 'alert'} size={26} /></div>
          <div class="body">
            <h2>{d.model || (d.serial === '(no serial number)' ? 'Unreadable USB device' : 'New device')} <span class="state mono">{d.state}</span></h2>
            <p>{stateText(d.state, d.serial)}</p>
          </div>
        </li>
      {/each}
    </ul>

    {#if !app.devices.length || showGuide}
      <SetupGuide compact={app.devices.length > 0} />
    {/if}
  </div>
</div>

<style>
  .home {
    height: 100%;
    overflow: auto;
    background:
      linear-gradient(var(--grid) 1px, transparent 1px) 0 0 / 24px 24px,
      linear-gradient(90deg, var(--grid) 1px, transparent 1px) 0 0 / 24px 24px,
      var(--bg);
  }
  .inner {
    max-width: 1080px;
    margin: 0 auto;
    padding: 36px 28px 80px;
  }
  header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 22px;
  }
  h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 30px;
    line-height: 1.1;
    letter-spacing: -0.02em;
    font-weight: 700;
  }
  .head-actions {
    display: flex;
    gap: 6px;
  }
  .devices {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 12px;
  }
  .device {
    display: grid;
    grid-template-columns: 132px 1fr auto;
    gap: 24px;
    align-items: center;
    padding: 18px 22px 18px 18px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .device.waiting {
    grid-template-columns: 56px 1fr;
    border-style: dashed;
    background: color-mix(in srgb, var(--surface) 60%, transparent);
  }
  .pending {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    color: var(--accent);
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 10px;
    font-family: var(--font-display);
    font-size: 20px;
    letter-spacing: -0.01em;
  }
  .rename {
    width: 28px;
    height: 28px;
    opacity: 0;
  }
  .device:hover .rename,
  .rename:focus-visible {
    opacity: 1;
  }
  .state {
    font-size: 11.5px;
    font-weight: 500;
    padding: 2px 8px;
    border-radius: 10px;
    background: var(--surface-2);
    color: var(--text-2);
  }
  .waiting p {
    margin: 0;
    color: var(--text-2);
    max-width: 62ch;
  }
  form input {
    font-size: 18px;
    width: min(360px, 100%);
    margin-bottom: 8px;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 28px;
    margin: 0;
  }
  .facts div {
    display: grid;
    gap: 1px;
  }
  dt {
    font-size: 12px;
    color: var(--text-2);
  }
  dd {
    margin: 0;
    font-weight: 550;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .storage dd {
    flex-wrap: wrap;
    font-weight: 500;
  }
  .bar {
    display: block;
    width: 100%;
    height: 5px;
    margin-top: 4px;
    border-radius: 3px;
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--text-2);
  }
  .charging {
    color: var(--ok);
  }
  .hint {
    margin: 12px 0 0;
    font-size: 12.5px;
    color: var(--text-2);
    max-width: 70ch;
  }
  .open {
    display: grid;
    gap: 8px;
  }
  .open .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .open .btn {
    justify-content: center;
  }
  .notice {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 12px 16px;
    margin-bottom: 16px;
    border-radius: var(--radius);
    border: 1px solid var(--danger);
    color: var(--danger);
  }
  .notice p {
    margin: 0;
  }
  .notice.warn {
    align-items: flex-start;
    border-color: var(--accent);
    color: var(--text);
    background: color-mix(in srgb, var(--accent) 7%, var(--surface));
  }
  .notice.warn > :global(svg) {
    color: var(--accent);
    margin-top: 2px;
  }
  .notice.warn div {
    display: grid;
    gap: 4px;
  }
  .notice .path {
    font-size: 12.5px;
    overflow-wrap: anywhere;
  }
  @media (max-width: 980px) {
    .device {
      grid-template-columns: 96px 1fr;
    }
    .open {
      grid-column: 1 / -1;
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
