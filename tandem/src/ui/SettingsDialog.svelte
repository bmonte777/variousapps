<script lang="ts">
  import { onMount } from 'svelte';
  import { api, pickFolder } from '../lib/api';
  import { QUALITY, app, folderFor, settings, toast, type Quality } from '../lib/state.svelte';
  import { THEMES } from '../lib/themes';
  import Icon from './Icon.svelte';
  import { copyReport } from '../lib/report';
  let reporting = $state(false);

  let { onclose }: { onclose: () => void } = $props();
  let section = $state<'look' | 'mirror' | 'input' | 'folders' | 'about'>('look');

  const sections = [
    { id: 'look', label: 'Appearance', icon: 'sun' },
    { id: 'mirror', label: 'Mirroring', icon: 'mirror' },
    { id: 'input', label: 'Mouse and keys', icon: 'keyboard' },
    { id: 'folders', label: 'Folders', icon: 'folder' },
    { id: 'about', label: 'About', icon: 'info' },
  ] as const;

  onMount(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onclose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  async function choose(kind: 'screenshots' | 'recordings' | 'downloads') {
    const p = await pickFolder(folderFor(kind));
    if (p) settings.folders[kind] = p;
  }

  const mbit = (b: number) => Math.round(b / 1_000_000);
  const qualities = Object.entries(QUALITY) as [Exclude<Quality, 'custom'>, (typeof QUALITY)['fast']][];
  const shortcuts = [
    ['Right click', 'Back'],
    ['Middle click', 'Home'],
    ['Mouse wheel', 'Scroll'],
    ['Ctrl+V', 'Paste the PC clipboard on the device'],
    ['Alt+H', 'Home'],
    ['Alt+B', 'Back'],
    ['Alt+S', 'Recent apps'],
    ['Alt+P', 'Power button'],
    ['Alt+O', 'Device screen off / on (mirroring continues)'],
    ['Alt+R', 'Rotate'],
    ['Alt+N', 'Notifications'],
    ['Alt+↑ / Alt+↓', 'Volume'],
    ['F11 or Alt+F', 'Full screen'],
    ['Ctrl+Tab', 'Next tab'],
  ];
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim" onclick={onclose}>
  <div class="panel" role="dialog" aria-modal="true" aria-label="Settings" onclick={(e) => e.stopPropagation()}>
    <nav>
      <h2>Settings</h2>
      {#each sections as s}
        <button class:on={section === s.id} onclick={() => (section = s.id)}><Icon name={s.icon} size={16} />{s.label}</button>
      {/each}
    </nav>
    <div class="content">
      <button class="icon-btn close" onclick={onclose} aria-label="Close"><Icon name="x" /></button>

      {#if section === 'look'}
        <h3>Display mode</h3>
        <div class="seg">
          {#each [['day', 'Day', 'sun'], ['night', 'Night', 'moon'], ['auto', 'Follow Windows', 'auto']] as [id, label, icon]}
            <button class:on={settings.mode === id} onclick={() => (settings.mode = id as typeof settings.mode)}><Icon name={icon} size={15} />{label}</button>
          {/each}
        </div>
        <h3>Design</h3>
        <div class="themes">
          {#each THEMES as t}
            <button class="theme" class:on={settings.theme === t.id} onclick={() => (settings.theme = t.id)}>
              <span class="swatch" style:background={t.day.bg}>
                <span style:background={t.day.surface}></span>
                <span style:background={t.night.bg}></span>
                <span class="acc" style:background={t.day.accent}></span>
                <span class="acc" style:background={t.night.accent}></span>
              </span>
              <strong style:font-family={t.display}>{t.name}</strong>
              <span class="muted">{t.note}</span>
            </button>
          {/each}
        </div>
      {:else if section === 'mirror'}
        <h3>Picture quality</h3>
        <p class="lead">Applies the next time mirroring starts. Higher quality uses more of the cable and the PC's graphics card; the delay stays about the same.</p>
        <div class="options">
          {#each qualities as [id, q]}
            <label class="opt" class:on={settings.quality === id}>
              <input type="radio" name="q" value={id} bind:group={settings.quality} />
              <strong>{q.label}</strong><span class="muted">{q.note}</span>
            </label>
          {/each}
          <label class="opt" class:on={settings.quality === 'custom'}>
            <input type="radio" name="q" value="custom" bind:group={settings.quality} />
            <strong>Custom</strong>
            <span class="custom">
              <label>Longest side
                <select bind:value={settings.custom.maxSize} disabled={settings.quality !== 'custom'}>
                  {#each [0, 2560, 2048, 1920, 1600, 1280, 1024, 800] as v}<option value={v}>{v ? `${v} px` : 'Full'}</option>{/each}
                </select>
              </label>
              <label>Bit rate
                <select value={mbit(settings.custom.bitRate)} onchange={(e) => (settings.custom.bitRate = +(e.currentTarget as HTMLSelectElement).value * 1_000_000)} disabled={settings.quality !== 'custom'}>
                  {#each [4, 6, 8, 12, 16, 24, 32, 48] as v}<option value={v}>{v} Mbit/s</option>{/each}
                </select>
              </label>
              <label>Frame rate
                <select bind:value={settings.custom.maxFps} disabled={settings.quality !== 'custom'}>
                  {#each [30, 60, 90, 120, 144, 0] as v}<option value={v}>{v ? `${v} fps` : 'Device max'}</option>{/each}
                </select>
              </label>
            </span>
          </label>
        </div>

        <h3>Sound</h3>
        <label class="check"><input type="checkbox" bind:checked={settings.audio} /><span><strong>Play the device's sound on this PC</strong><span class="muted">Android 11 or newer. While mirroring, sound plays only on the PC.</span></span></label>
        <label class="check" class:dim={!settings.audio}><input type="checkbox" bind:checked={settings.audioOnDevice} disabled={!settings.audio} /><span><strong>Keep the sound on the device too</strong><span class="muted">Android 13 or newer.</span></span></label>

        <h3>While mirroring</h3>
        <label class="check"><input type="checkbox" bind:checked={settings.stayAwake} /><span><strong>Keep the device awake</strong><span class="muted">Only while it's plugged in and mirroring.</span></span></label>
        <label class="check"><input type="checkbox" bind:checked={settings.screenOffOnStart} /><span><strong>Turn the device screen off when mirroring starts</strong><span class="muted">Saves battery; the picture on the PC keeps going. Alt+O turns it back on.</span></span></label>
        <label class="check"><input type="checkbox" bind:checked={settings.showTouches} /><span><strong>Show touches on the device</strong><span class="muted">Draws a dot where you click — useful for screen recordings.</span></span></label>
        <label class="check"><input type="checkbox" bind:checked={settings.powerOffOnClose} /><span><strong>Lock the device when mirroring stops</strong></span></label>
      {:else if section === 'input'}
        <h3>Mouse buttons</h3>
        <div class="pair">
          <label>Right click
            <select bind:value={settings.rightClick}><option value="back">Back</option><option value="menu">Menu key</option><option value="none">Nothing</option></select>
          </label>
          <label>Middle click
            <select bind:value={settings.middleClick}><option value="home">Home</option><option value="recents">Recent apps</option><option value="none">Nothing</option></select>
          </label>
        </div>
        <h3>Keyboard</h3>
        <p class="lead">Click the mirrored screen, then type. Text goes in with your PC's keyboard layout, accents included. Clipboard text copied on the device lands on the PC's clipboard automatically.</p>
        <table>
          <tbody>
            {#each shortcuts as [k, v]}
              <tr><td><kbd>{k}</kbd></td><td>{v}</td></tr>
            {/each}
          </tbody>
        </table>
      {:else if section === 'folders'}
        <h3>Where things are saved on this PC</h3>
        {#each [['screenshots', 'Screenshots'], ['recordings', 'Screen recordings'], ['downloads', 'Files copied from devices']] as [kind, label]}
          {@const k = kind as 'screenshots' | 'recordings' | 'downloads'}
          <div class="folder">
            <div>
              <strong>{label}</strong>
              <span class="mono path">{folderFor(k)}</span>
            </div>
            <button class="btn" onclick={() => api.openFolder(folderFor(k))}><Icon name="open" size={15} />Open</button>
            <button class="btn" onclick={() => choose(k)}>Change…</button>
            {#if settings.folders[k]}<button class="btn ghost" onclick={() => (settings.folders[k] = '')}>Reset</button>{/if}
          </div>
        {/each}
        <h3>File browser</h3>
        <label class="check"><input type="checkbox" bind:checked={settings.files.thumbnails} /><span><strong>Photo thumbnails</strong><span class="muted">Copies each visible photo (up to 15 MB) to show it. Turn off on slow cables.</span></span></label>
        <label class="check"><input type="checkbox" bind:checked={settings.files.foldersFirst} /><span><strong>Folders before files</strong></span></label>
        <label class="check"><input type="checkbox" bind:checked={settings.files.showHidden} /><span><strong>Show hidden files</strong><span class="muted">Names starting with a dot, like .thumbnails.</span></span></label>
      {:else}
        <h3>Tandem</h3>
        <dl class="about">
          <dt>Version</dt><dd class="mono">{app.engine.appVersion}</dd>
          <dt>Mirroring engine</dt><dd class="mono">scrcpy server {app.engine.scrcpy}</dd>
          <dt>USB link</dt><dd>Android Debug Bridge (adb), bundled</dd>
        </dl>
        <p class="lead">Tandem streams the device's own hardware-encoded video over the USB cable and decodes it on this PC's graphics card, the same method scrcpy uses.</p>
        <h3>Logs and connection report</h3>
        <p class="lead">Tandem logs every connection step, device change and error. The report adds this PC's USB link, drivers, devices and video decoding support — copy it and paste it into the chat with Claude when something doesn't connect.</p>
        <div class="row-btns">
          <button
            class="btn primary"
            disabled={reporting}
            onclick={async () => {
              reporting = true;
              try {
                await copyReport();
                toast('Connection report copied', 'ok');
              } catch (e) {
                toast(String(e), 'error');
              } finally {
                reporting = false;
              }
            }}><Icon name="doc" size={15} />{reporting ? 'Building report…' : 'Copy connection report'}</button
          >
          <button class="btn" onclick={() => api.openLogFolder().catch((e) => toast(String(e), 'error'))}><Icon name="open" size={15} />Open log folder</button>
        </div>
        <h3>USB connection</h3>
        <button
          class="btn"
          onclick={async () => {
            try {
              await api.restartAdb();
              toast('USB connection restarted', 'ok');
            } catch (e) {
              toast(String(e), 'error');
            }
          }}><Icon name="refresh" size={15} />Restart USB connection</button
        >
      {/if}
    </div>
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 300;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, #000 40%, transparent);
  }
  .panel {
    display: grid;
    grid-template-columns: 210px 1fr;
    width: min(880px, calc(100vw - 40px));
    height: min(640px, calc(100vh - 40px));
    border-radius: calc(var(--radius) * 1.3);
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
  }
  nav {
    padding: 18px 10px;
    background: color-mix(in srgb, var(--surface) 55%, var(--bg));
    border-right: 1px solid var(--line);
  }
  nav h2 {
    margin: 0 10px 14px;
    font-family: var(--font-display);
    font-size: 19px;
  }
  nav button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 10px;
    border: none;
    border-radius: calc(var(--radius) * 0.7);
    background: none;
    text-align: left;
  }
  nav button:hover {
    background: var(--surface-2);
  }
  nav button.on {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    color: var(--accent);
    font-weight: 600;
  }
  .content {
    position: relative;
    overflow: auto;
    padding: 22px 28px 28px;
    user-select: text;
  }
  .close {
    position: absolute;
    top: 12px;
    right: 12px;
  }
  h3 {
    margin: 22px 0 10px;
    font-size: 14px;
  }
  h3:first-of-type {
    margin-top: 6px;
  }
  .lead {
    margin: -4px 0 12px;
    color: var(--text-2);
    max-width: 62ch;
  }
  .muted {
    color: var(--text-2);
    font-size: 12.5px;
  }
  .seg {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: calc(var(--radius) * 0.8);
    background: var(--bg);
    border: 1px solid var(--line);
  }
  .seg button {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 12px;
    border: none;
    border-radius: calc(var(--radius) * 0.6);
    background: none;
    color: var(--text-2);
    font-weight: 550;
  }
  .seg button.on {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px color-mix(in srgb, var(--text) 18%, transparent);
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }
  .theme {
    display: grid;
    gap: 4px;
    padding: 12px;
    text-align: left;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--bg);
  }
  .theme.on {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .theme strong {
    font-size: 16px;
  }
  .swatch {
    display: grid;
    grid-template-columns: 1fr 1fr 22px 22px;
    gap: 4px;
    height: 34px;
    padding: 4px;
    border-radius: 6px;
    margin-bottom: 6px;
    border: 1px solid color-mix(in srgb, var(--text) 10%, transparent);
  }
  .swatch span {
    border-radius: 3px;
  }
  .options {
    display: grid;
    gap: 8px;
  }
  .opt {
    display: grid;
    grid-template-columns: 20px 1fr;
    column-gap: 10px;
    align-items: baseline;
    padding: 10px 12px;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    cursor: pointer;
  }
  .opt.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 6%, transparent);
  }
  .opt input {
    grid-row: span 2;
    accent-color: var(--accent);
  }
  .custom {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 8px;
  }
  .custom label,
  .pair label {
    display: grid;
    gap: 4px;
    font-size: 12.5px;
    color: var(--text-2);
  }
  .pair {
    display: flex;
    gap: 20px;
  }
  .check {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 8px 0;
    cursor: pointer;
  }
  .check input {
    margin-top: 3px;
    accent-color: var(--accent);
    width: 16px;
    height: 16px;
  }
  .check span {
    display: grid;
    gap: 1px;
  }
  .check.dim {
    opacity: 0.5;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    max-width: 560px;
  }
  td {
    padding: 6px 0;
    border-bottom: 1px solid var(--line);
  }
  td:first-child {
    width: 170px;
  }
  kbd {
    font-family: var(--font-mono);
    font-size: 12px;
    padding: 2px 7px;
    border-radius: 5px;
    border: 1px solid var(--line);
    border-bottom-width: 2px;
    background: var(--bg);
  }
  .folder {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
  }
  .folder div {
    flex: 1;
    display: grid;
    min-width: 0;
  }
  .path {
    font-size: 12px;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .about {
    display: grid;
    grid-template-columns: 150px 1fr;
    gap: 6px 12px;
    margin: 0 0 14px;
  }
  .about dt {
    color: var(--text-2);
  }
  .about dd {
    margin: 0;
  }
  .row-btns {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
