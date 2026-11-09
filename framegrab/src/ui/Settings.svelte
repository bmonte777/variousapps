<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { THEMES, type ThemeId } from '../lib/themes';
  import { settings, saveSettings, fileName } from '../lib/settings.svelte';
  import { platform, isTauri } from '../lib/platform';
  import { refreshTheme, toast, errText } from '../lib/ui.svelte';
  import { FORMATS } from '../lib/editor/export';
  import { defaultExportDir, libraryDir, reveal, tauriInvoke } from '../lib/native';

  let { onBack, onBubbleChange }: { onBack: () => void; onBubbleChange: () => void } = $props();

  let exportDefault = $state('');
  let libDir = $state('');
  onMount(async () => {
    exportDefault = await defaultExportDir().catch(() => '');
    libDir = await libraryDir().catch(() => '');
  });

  function set<K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) {
    settings[k] = v;
    saveSettings();
  }

  function pickTheme(id: ThemeId) {
    set('theme', id);
    refreshTheme();
    onBubbleChange();
  }

  function pickMode(m: 'auto' | 'day' | 'night') {
    set('mode', m);
    refreshTheme();
  }

  async function chooseFolder() {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const dir = await open({ directory: true, multiple: false, defaultPath: settings.exportDir || exportDefault });
      if (typeof dir === 'string') set('exportDir', dir);
    } catch (e) {
      toast(`Could not open the folder picker: ${errText(e)}`, 'error');
    }
  }

  const sample = $derived(fileName(settings.nameTemplate, 'png'));
</script>

<div class="page">
  <header class="bar">
    <button class="icon-btn" onclick={onBack} aria-label="Back"><Icon name="back" /></button>
    <h1>Settings</h1>
  </header>

  <section>
    <h2>Look</h2>
    <div class="themes" role="radiogroup" aria-label="Theme">
      {#each THEMES as t}
        <button class="theme" class:on={settings.theme === t.id} role="radio" aria-checked={settings.theme === t.id} onclick={() => pickTheme(t.id)} style="font-family:{t.font}">
          <span class="swatch">
            <span style="background:{t.day.bg}"><i style="background:{t.day.accent}"></i><i style="background:{t.day.surface}"></i></span>
            <span style="background:{t.night.bg}"><i style="background:{t.night.accent}"></i><i style="background:{t.night.surface}"></i></span>
          </span>
          <span class="tname" style="font-weight:{t.displayWeight}">{t.name}</span>
          <span class="tabout">{t.about}</span>
        </button>
      {/each}
    </div>
    <div class="line">
      <span>Day or Night</span>
      <div class="seg" role="radiogroup" aria-label="Day or Night">
        {#each [['auto', 'Follow system'], ['day', 'Day'], ['night', 'Night']] as [id, label]}
          <button role="radio" aria-checked={settings.mode === id} class:on={settings.mode === id} onclick={() => pickMode(id as 'auto' | 'day' | 'night')}>{label}</button>
        {/each}
      </div>
    </div>
  </section>

  <section>
    <h2>After a capture</h2>
    <div class="line">
      <span>
        What happens next
        <small>{settings.afterCapture === 'edit' ? (platform === 'android' ? 'Framegrab opens so you can choose the area and edit.' : 'The editor opens with the new screenshot.') : platform === 'android' ? 'The whole screen is saved to Pictures/Framegrab and you stay where you are.' : 'The picture is saved to the export folder' + (settings.copyOnSave ? ' and copied' : '') + ' without opening Framegrab.'}</small>
      </span>
      <div class="seg" role="radiogroup" aria-label="After a capture">
        <button role="radio" aria-checked={settings.afterCapture === 'edit'} class:on={settings.afterCapture === 'edit'} onclick={() => { set('afterCapture', 'edit'); onBubbleChange(); }}>Open editor</button>
        <button role="radio" aria-checked={settings.afterCapture === 'save'} class:on={settings.afterCapture === 'save'} onclick={() => { set('afterCapture', 'save'); onBubbleChange(); }}>Save straight away</button>
      </div>
    </div>
    {#if platform === 'windows'}
      <label class="line check">
        <span>Also copy it to the clipboard when saving straight away</span>
        <input type="checkbox" checked={settings.copyOnSave} onchange={(e) => set('copyOnSave', (e.currentTarget as HTMLInputElement).checked)} />
      </label>
    {/if}
    <label class="line check">
      <span>
        Adjust the area before keeping it
        <small>Shows handles and a Done button instead of capturing as soon as you let go.</small>
      </span>
      <input type="checkbox" checked={settings.pickerConfirm} onchange={(e) => set('pickerConfirm', (e.currentTarget as HTMLInputElement).checked)} />
    </label>
    {#if platform === 'windows'}
      <label class="line check">
        <span>Magnifier next to the pointer while picking an area</span>
        <input type="checkbox" checked={settings.showLoupe} onchange={(e) => set('showLoupe', (e.currentTarget as HTMLInputElement).checked)} />
      </label>
    {/if}
  </section>

  <section>
    <h2>Floating capture button</h2>
    <label class="line check">
      <span>Show the floating button</span>
      <input type="checkbox" checked={settings.showBubble} onchange={(e) => { set('showBubble', (e.currentTarget as HTMLInputElement).checked); onBubbleChange(); }} />
    </label>
    {#if platform === 'windows'}
      <div class="line">
        <span>Clicking it captures</span>
        <div class="seg" role="radiogroup" aria-label="Floating button captures">
          {#each [['region', 'An area'], ['full', 'This screen'], ['all', 'All screens']] as [id, label]}
            <button role="radio" aria-checked={settings.bubbleClick === id} class:on={settings.bubbleClick === id} onclick={() => set('bubbleClick', id as 'region')}>{label}</button>
          {/each}
        </div>
      </div>
    {/if}
    <div class="line">
      <span>Wait after tapping it</span>
      <div class="seg" role="radiogroup" aria-label="Wait after tapping">
        {#each [0, 3, 5, 10] as d}
          <button role="radio" aria-checked={settings.bubbleDelay === d} class:on={settings.bubbleDelay === d} onclick={() => { set('bubbleDelay', d); onBubbleChange(); }}>{d === 0 ? 'No wait' : `${d} s`}</button>
        {/each}
      </div>
    </div>
    <label class="line">
      <span>Size <output>{settings.bubbleSize}</output></span>
      <input type="range" min={platform === 'android' ? 40 : 44} max={platform === 'android' ? 76 : 96} bind:value={settings.bubbleSize} onchange={() => { saveSettings(); onBubbleChange(); }} />
    </label>
    <label class="line">
      <span>Opacity <output>{Math.round(settings.bubbleOpacity * 100)}%</output></span>
      <input type="range" min="0.35" max="1" step="0.05" bind:value={settings.bubbleOpacity} onchange={() => { saveSettings(); onBubbleChange(); }} />
    </label>
    {#if platform === 'android'}
      <p class="note">Tap to take a screenshot. Long-press for Record screen, Record an area and Open Framegrab. While recording, a tap stops it. Drag the button to move it; it settles against the nearest edge.</p>
    {:else}
      <p class="note">Drag the button to move it. Right-click it for full screen, all screens, recording and delays. While recording, a click stops it.</p>
    {/if}
  </section>

  <section>
    <h2>Recording video</h2>
    <div class="line">
      <span>
        Sound
        <small>{settings.recSound === 'none' ? 'Videos are silent.' : settings.recSound === 'system' ? 'What the device plays is recorded.' : 'What the device plays and what the microphone hears.'}{platform === 'android' && settings.recSound !== 'none' ? ' Some apps keep their sound out of recordings.' : ''}</small>
      </span>
      <div class="seg" role="radiogroup" aria-label="Sound">
        {#each [['none', 'No sound'], ['system', 'Device sound'], ['both', 'Device and mic']] as [id, label]}
          <button role="radio" aria-checked={settings.recSound === id} class:on={settings.recSound === id} onclick={() => { set('recSound', id as 'none'); onBubbleChange(); }}>{label}</button>
        {/each}
      </div>
    </div>
    <div class="line">
      <span>
        Video size
        <small>The largest the shorter side gets. Smaller files and lighter work for the {platform === 'android' ? 'phone' : 'PC'}.</small>
      </span>
      <div class="seg" role="radiogroup" aria-label="Video size">
        {#each [[0, 'Screen size'], [1080, '1080p'], [720, '720p']] as [v, label]}
          <button role="radio" aria-checked={settings.recMaxShort === v} class:on={settings.recMaxShort === v} onclick={() => { set('recMaxShort', v as number); onBubbleChange(); }}>{label}</button>
        {/each}
      </div>
    </div>
    <div class="line">
      <span>Frames per second <small>60 is smoother for games and scrolling; 30 makes smaller files.</small></span>
      <div class="seg" role="radiogroup" aria-label="Frames per second">
        {#each [30, 60] as f}
          <button role="radio" aria-checked={settings.recFps === f} class:on={settings.recFps === f} onclick={() => { set('recFps', f as 30 | 60); onBubbleChange(); }}>{f} fps</button>
        {/each}
      </div>
    </div>
    <label class="line check">
      <span>Count down 3, 2, 1 before recording</span>
      <input type="checkbox" checked={settings.recCountdown} onchange={(e) => { set('recCountdown', (e.currentTarget as HTMLInputElement).checked); onBubbleChange(); }} />
    </label>
    {#if platform === 'windows'}
      <label class="line check">
        <span>Show the mouse pointer</span>
        <input type="checkbox" checked={settings.recCursor} onchange={(e) => set('recCursor', (e.currentTarget as HTMLInputElement).checked)} />
      </label>
      <label class="line check">
        <span>
          Highlight mouse clicks
          <small>A ring appears in the video wherever you click.</small>
        </span>
        <input type="checkbox" checked={settings.recClicks} onchange={(e) => set('recClicks', (e.currentTarget as HTMLInputElement).checked)} />
      </label>
    {:else}
      <label class="line check">
        <span>
          Hide the floating button while recording
          <small>Android records anything on screen, the button too. Stop from the notification or the Record tile instead.</small>
        </span>
        <input type="checkbox" checked={settings.recHideBubble} onchange={(e) => { set('recHideBubble', (e.currentTarget as HTMLInputElement).checked); onBubbleChange(); }} />
      </label>
    {/if}
  </section>

  {#if platform === 'windows'}
    <section>
      <h2>Tray and window</h2>
      <div class="line">
        <span>Clicking the tray icon captures</span>
        <div class="seg" role="radiogroup" aria-label="Tray icon captures">
          {#each [['region', 'An area'], ['full', 'This screen'], ['all', 'All screens']] as [id, label]}
            <button role="radio" aria-checked={settings.trayClick === id} class:on={settings.trayClick === id} onclick={() => set('trayClick', id as 'region')}>{label}</button>
          {/each}
        </div>
      </div>
      <label class="line check">
        <span>
          Keep running in the tray when the window is closed
          <small>So the tray icon and the floating button keep working.</small>
        </span>
        <input
          type="checkbox"
          checked={settings.closeToTray}
          onchange={(e) => {
            set('closeToTray', (e.currentTarget as HTMLInputElement).checked);
            if (isTauri) tauriInvoke('set_close_to_tray', { on: settings.closeToTray });
          }}
        />
      </label>
    </section>
  {/if}

  <section>
    <h2>Exports</h2>
    <div class="line">
      <span>Format</span>
      <div class="seg" role="radiogroup" aria-label="Export format">
        {#each FORMATS as f}
          <button role="radio" aria-checked={settings.exportFormat === f.id} class:on={settings.exportFormat === f.id} onclick={() => set('exportFormat', f.id)}>{f.label}</button>
        {/each}
      </div>
    </div>
    <label class="line">
      <span>
        File names
        <small>{sample}. Use {'{date}'} and {'{time}'}.</small>
      </span>
      <input class="text" type="text" bind:value={settings.nameTemplate} onchange={saveSettings} spellcheck="false" />
    </label>
    {#if platform === 'windows'}
      <div class="line">
        <span>
          Folder
          <small>{settings.exportDir || exportDefault}</small>
        </span>
        <div class="btns">
          <button class="ghost small" onclick={chooseFolder}><Icon name="folder" size={16} />Choose…</button>
          {#if settings.exportDir}<button class="ghost small" onclick={() => set('exportDir', '')}>Use Pictures</button>{/if}
          <button class="ghost small" onclick={() => reveal(settings.exportDir || exportDefault)}>Open</button>
        </div>
      </div>
    {:else}
      <p class="note">Pictures go to Pictures/Framegrab and PDFs to Download/Framegrab, so they show up in the gallery and the Files app.</p>
    {/if}
  </section>

  <section>
    <h2>About</h2>
    <p class="note">Framegrab {__APP_VERSION__}. Screenshots and recordings stay inside the app until you save, copy or share them, and edits never change the original capture.</p>
    {#if platform === 'windows' && libDir}
      <div class="btns">
        <button class="ghost small" onclick={() => reveal(libDir)}><Icon name="folder" size={16} />Open the library folder</button>
        <button class="ghost small danger" onclick={() => tauriInvoke('quit_app')}><Icon name="power" size={16} />Quit Framegrab</button>
      </div>
    {/if}
  </section>
</div>

<style>
  .page {
    max-width: 860px;
    margin: 0 auto;
    padding: 0 20px 48px;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 0 6px;
    position: sticky;
    top: 0;
    background: var(--bg);
    z-index: 2;
  }
  h1 {
    margin: 0;
    font-size: 26px;
    font-weight: var(--display-weight);
  }
  section {
    margin-top: 22px;
    padding: 6px 20px 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
  }
  h2 {
    margin: 12px 0 6px;
    font-size: 17px;
    font-weight: 700;
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 10px;
    margin: 10px 0 6px;
  }
  .theme {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 10px;
    border: 1.5px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    text-align: left;
    cursor: pointer;
  }
  .theme.on {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent);
  }
  .swatch {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 100%;
    height: 44px;
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: 4px;
  }
  .swatch > span {
    display: flex;
    align-items: flex-end;
    gap: 4px;
    padding: 6px;
  }
  .swatch i {
    display: block;
    width: 14px;
    height: 14px;
    border-radius: 3px;
  }
  .tname {
    font-size: 16px;
  }
  .tabout {
    font-size: 12.5px;
    color: var(--muted);
    line-height: 1.35;
  }
  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 18px;
    padding: 12px 0;
    border-top: 1px solid var(--line);
  }
  section > h2 + .line,
  .themes + .line {
    border-top: 0;
  }
  .line > span {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-width: 60ch;
  }
  .line small {
    color: var(--muted);
    font-size: 13px;
    line-height: 1.4;
    word-break: break-word;
  }
  .line output {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .check {
    cursor: pointer;
  }
  .check input {
    width: 22px;
    height: 22px;
    accent-color: var(--accent);
    flex: none;
  }
  .line input[type='range'] {
    width: min(260px, 100%);
    accent-color: var(--accent);
  }
  .text {
    flex: 1 1 240px;
    max-width: 360px;
    padding: 9px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    font: 15px var(--font);
  }
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 3px;
    padding: 3px;
    border-radius: calc(var(--radius) + 3px);
    background: var(--surface-2);
  }
  .seg button {
    min-height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius);
    background: transparent;
    color: var(--text);
    font: 600 13.5px var(--font);
    cursor: pointer;
  }
  .seg button.on {
    background: var(--accent);
    color: var(--on-accent);
  }
  .btns {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .note {
    color: var(--muted);
    font-size: 14px;
    line-height: 1.5;
    max-width: 70ch;
  }
  .danger {
    color: var(--danger);
  }
  @media (max-width: 600px) {
    .page {
      padding: 0 12px 40px;
    }
    section {
      padding: 4px 14px 12px;
    }
  }
</style>
