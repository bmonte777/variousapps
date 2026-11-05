<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ago, fmtDate, fmtDateTime } from '../../lib/core/dates';
  import { catalog } from '../../lib/catalog.svelte';
  import { ensurePermission, scheduleQuotaReminders } from '../../lib/notify';
  import { isAndroid, isTauri, Native, openExternal, platformName, setCloseToTray } from '../../lib/platform';
  import { repos } from '../../lib/repos.svelte';
  import { device, patchDevice, patchShared, shared } from '../../lib/settings.svelte';
  import { store } from '../../lib/store.svelte';
  import { findOrCreateGist, syncNow, syncState } from '../../lib/sync.svelte';
  import { THEMES, type Theme } from '../../lib/themes';
  import { auth, checkAccess, forgetClassic, forgetToken, saveClassic, saveToken, type AccessCheck } from '../../lib/token.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';

  let tokenInput = $state('');
  let tokenBusy = $state(false);
  let tokenMsg = $state('');
  let classicInput = $state('');
  let classicMsg = $state('');
  let checks = $state<AccessCheck[]>([]);
  let gistBusy = $state(false);
  let gistInput = $state(device.gistId);
  let dev = $state<{ isXiaomi: boolean; ignoringBatteryOptimizations: boolean; canInstall: boolean; model: string } | null>(null);
  let bg = $state<{ at: number; result: string } | null>(null);

  onMount(async () => {
    if (isAndroid) {
      dev = await Native.deviceInfo().catch(() => null);
      bg = await Native.lastCheck().catch(() => null);
    }
    if (ui.settingsSection) {
      await tick();
      document.getElementById('set-' + ui.settingsSection)?.scrollIntoView({ block: 'start' });
    }
  });

  async function onSaveToken() {
    tokenBusy = true;
    tokenMsg = '';
    try {
      const login = await saveToken(tokenInput);
      tokenInput = '';
      tokenMsg = `Saved. Signed in as ${login}.`;
      checks = await checkAccess();
      store.noteToken(login, auth.expires);
      if (!device.gistId) {
        const id = await findOrCreateGist(false).catch(() => null);
        if (id) {
          gistInput = id;
          syncNow();
        }
      }
      catalog.scan(true);
      repos.loadMinutes();
    } catch (e) {
      tokenMsg = (e as Error).message;
    } finally {
      tokenBusy = false;
    }
  }

  async function onSaveClassic() {
    classicMsg = '';
    try {
      await saveClassic(classicInput);
      classicInput = '';
      classicMsg = 'Saved.';
      checks = await checkAccess();
      if (!device.gistId) {
        const id = await findOrCreateGist(false).catch(() => null);
        if (id) {
          gistInput = id;
          syncNow();
        }
      }
      repos.loadMinutes();
    } catch (e) {
      classicMsg = (e as Error).message;
    }
  }

  async function onForgetClassic() {
    await forgetClassic();
    classicMsg = 'Removed.';
  }

  async function onCheck() {
    tokenBusy = true;
    checks = await checkAccess();
    if (auth.login) store.noteToken(auth.login, auth.expires);
    tokenBusy = false;
  }

  async function onForget() {
    if (await ui.ask('Remove the token from this device?', 'Hangar stops checking for builds here until you paste a token again. Your other devices are not affected.', 'Remove', true)) {
      await forgetToken();
      checks = [];
    }
  }

  async function onGist(create: boolean) {
    gistBusy = true;
    try {
      const id = await findOrCreateGist(create);
      if (id) {
        gistInput = id;
        ui.say(create ? 'Sync is set up' : 'Found your Hangar Gist', 'ok');
        await syncNow();
      } else ui.say('No Hangar Gist on your account yet — tap “Create sync Gist”', 'info');
    } catch (e) {
      ui.say(`Gist: ${(e as Error).message}`, 'error');
    } finally {
      gistBusy = false;
    }
  }

  function swatch(t: Theme, night: boolean) {
    const p = night ? t.night : t.day;
    return [p.bg, p.card.startsWith('linear') ? p.surface : p.card, p.accent, p.up, p.text];
  }
</script>

<div class="scroll page">
  <div class="cols">
    <!-- ------------------------------------------------ GitHub -->
    <section class="panel stack" id="set-github">
      <h2><Icon name="key" /> GitHub token</h2>
      {#if auth.hasToken}
        <div class="row wrap">
          <span class="chip s-current">On this device</span>
          <span class="small">{auth.login ? `Signed in as ${auth.login}` : ''}{auth.expires ? ` · expires ${fmtDate(auth.expires)}` : ''}</span>
        </div>
      {:else}
        <p class="small muted">Kept in {isAndroid ? 'Android’s encrypted storage (Keystore)' : isTauri ? 'Windows Credential Manager' : 'this browser session only'}. Never synced and never put in the Gist — paste it on each device.</p>
      {/if}
      <label class="field">
        <span class="label">{auth.hasToken ? 'Replace the token' : 'Paste the token'}</span>
        <input id="tok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" bind:value={tokenInput} />
      </label>
      <div class="row wrap">
        <button class="btn primary" disabled={tokenBusy || !tokenInput.trim()} onclick={onSaveToken}><Icon name="check" />Save token</button>
        {#if auth.hasToken}
          <button class="btn" disabled={tokenBusy} onclick={onCheck}><Icon name="info" />Test access</button>
          <button class="btn danger" onclick={onForget}>Remove</button>
        {/if}
      </div>
      {#if tokenMsg}<p class="small">{tokenMsg}</p>{/if}
      {#if checks.length}
        <ul class="checks">
          {#each checks as c (c.label)}
            <li><span class="dot {c.ok ? 'success' : 'failure'}"></span><b>{c.label}</b><span class="small muted">{c.detail}</span></li>
          {/each}
        </ul>
      {/if}
      <details class="howto" open={!auth.hasToken}>
        <summary><b>How to make the token on github.com</b></summary>
        <ol class="steps small">
          <li>On github.com, click your profile picture (top right) › <b>Settings</b>.</li>
          <li>At the bottom of the left menu: <b>Developer settings</b> › <b>Personal access tokens</b> › <b>Fine-grained tokens</b> › <b>Generate new token</b>.</li>
          <li><b>Token name</b>: “Hangar – {device.deviceName}”. <b>Resource owner</b>: you. <b>Expiration</b>: up to a year — Hangar puts the date in Quota and reminds you.</li>
          <li><b>Repository access</b>: tick <b>All repositories</b>.</li>
          <li><b>Repository permissions</b> — open the list and set:
            <b>Actions</b>: Read and write ·
            <b>Administration</b>: Read and write (public/private switch) ·
            <b>Contents</b>: Read-only (releases, files, commits) ·
            <b>Metadata</b>: Read-only (set automatically).</li>
          <li>Click <b>Generate token</b>, then the copy button next to the new <b>github_pat_…</b> code.</li>
          <li>Paste it in the box above and tap <b>Save token</b>. Do the same on each device (or make one token per device).</li>
        </ol>
        <button class="btn small" onclick={() => openExternal('https://github.com/settings/personal-access-tokens/new')}><Icon name="external" size={18} />Open the token page</button>
      </details>

      <h3>Extra token (Gist sync and Actions minutes)</h3>
      <p class="small muted">GitHub’s new tokens cannot reach Gists or billing, so these two use a second, classic token. It is kept like the first one and never synced.{auth.hasClassic ? ' One is saved on this device.' : ''}</p>
      <label class="field">
        <span class="label">{auth.hasClassic ? 'Replace the extra token' : 'Paste the extra token'}</span>
        <input id="tok2" type="password" autocomplete="off" spellcheck="false" placeholder="ghp_…" bind:value={classicInput} />
      </label>
      <div class="row wrap">
        <button class="btn primary" disabled={!classicInput.trim()} onclick={onSaveClassic}><Icon name="check" />Save extra token</button>
        {#if auth.hasClassic}<button class="btn danger" onclick={onForgetClassic}>Remove</button>{/if}
      </div>
      {#if classicMsg}<p class="small">{classicMsg}</p>{/if}
      <details class="howto" open={!auth.hasClassic}>
        <summary><b>How to make the extra token on github.com</b></summary>
        <ol class="steps small">
          <li>Click your profile picture (top right) › <b>Settings</b> › <b>Developer settings</b> › <b>Personal access tokens</b> › <b>Tokens (classic)</b>.</li>
          <li>Click <b>Generate new token</b> › <b>Generate new token (classic)</b>.</li>
          <li><b>Note</b>: “Hangar extra”. <b>Expiration</b>: as long as you like.</li>
          <li>Tick only two boxes: <b>gist</b>, and <b>user</b> (the main <b>user</b> box is enough).</li>
          <li>Click <b>Generate token</b>, copy the <b>ghp_…</b> code, paste it above and tap <b>Save extra token</b>.</li>
        </ol>
        <button class="btn small" onclick={() => openExternal('https://github.com/settings/tokens/new?scopes=gist,user&description=Hangar%20extra')}><Icon name="external" size={18} />Open the page with the boxes pre-ticked</button>
      </details>
    </section>

    <!-- ------------------------------------------------ Sync -->
    <section class="panel stack" id="set-sync">
      <h2><Icon name="sync" /> Sync between devices</h2>
      <p class="small muted">Quota entries, pins, hidden apps and these settings sync through one secret Gist. The token does not.</p>
      <div class="row wrap">
        <span class="chip">{syncState.status === 'ok' ? 'Up to date' : syncState.status}</span>
        <span class="small">{syncState.message}{syncState.lastSync ? ` · ${ago(syncState.lastSync)}` : ''}</span>
      </div>
      <label class="field">
        <span class="label">Gist ID</span>
        <input id="gist" type="text" spellcheck="false" placeholder="found or created automatically" bind:value={gistInput} onchange={() => patchDevice({ gistId: gistInput.trim() })} />
      </label>
      <div class="row wrap">
        <button class="btn" disabled={!auth.hasToken || gistBusy} onclick={() => onGist(false)}><Icon name="search" />Find my Hangar Gist</button>
        <button class="btn" disabled={!auth.hasToken || gistBusy} onclick={() => onGist(true)}><Icon name="plus" />Create sync Gist</button>
        <button class="btn primary" disabled={!device.gistId} onclick={() => syncNow()}><Icon name="refresh" />Sync now</button>
      </div>
      <label class="row toggle">
        <span class="grow">Sync automatically</span>
        <button class="switch-hit" role="switch" aria-checked={device.syncAuto} aria-label="Sync automatically" onclick={() => patchDevice({ syncAuto: !device.syncAuto })}><span class="switch" class:on={device.syncAuto}></span></button>
      </label>
      <label class="field">
        <span class="label">This device’s name</span>
        <input id="devname" type="text" bind:value={device.deviceName} onchange={() => { patchDevice({ deviceName: device.deviceName.trim() || 'Device' }); store.renameDevice(device.deviceName); }} />
      </label>
      {#if Object.keys(store.devices).length > 1}
        <div class="small muted">Devices seen: {Object.values(store.devices).map((d) => `${d.name} (${d.platform}, ${ago(d.seenAt)})`).join(' · ')}</div>
      {/if}
    </section>

    <!-- ------------------------------------------------ Appearance -->
    <section class="panel stack span2" id="set-look">
      <h2><Icon name="sun" /> Look</h2>
      <div class="themes">
        {#each THEMES as t (t.id)}
          <button class="theme" class:on={shared.theme === t.id} aria-pressed={shared.theme === t.id} onclick={() => patchShared({ theme: t.id })}>
            <span class="sw">
              {#each swatch(t, ui.night) as c, i (i)}<i style="background:{c}"></i>{/each}
            </span>
            <b style="font-family:{t.fontDisplay};font-weight:{t.displayWeight}">{t.name}</b>
            <span class="small muted">{t.tagline}</span>
          </button>
        {/each}
      </div>
      <div class="row wrap">
        <span class="label">Display mode</span>
        {#each ['auto', 'day', 'night'] as m (m)}
          <button class="btn small" class:primary={shared.mode === m} aria-pressed={shared.mode === m} onclick={() => patchShared({ mode: m as 'auto' | 'day' | 'night' })}>
            <Icon name={m === 'auto' ? 'auto' : m === 'day' ? 'sun' : 'moon'} size={18} />{m === 'auto' ? 'Auto (follows the system)' : m === 'day' ? 'Day' : 'Night'}
          </button>
        {/each}
      </div>
      <label class="row toggle">
        <span class="grow">Status words from the theme (“{ui.theme.words.update}”) instead of plain ones (“Update ready”)</span>
        <button class="switch-hit" role="switch" aria-checked={shared.themeWords} aria-label="Theme status words" onclick={() => patchShared({ themeWords: !shared.themeWords })}><span class="switch" class:on={shared.themeWords}></span></button>
      </label>
    </section>

    <!-- ------------------------------------------------ Notifications -->
    <section class="panel stack" id="set-notify">
      <h2><Icon name="bell" /> New builds and reminders</h2>
      <label class="row toggle">
        <span class="grow">Tell me about new builds of my apps</span>
        <button class="switch-hit" role="switch" aria-checked={device.notifyBuilds} aria-label="New build notifications" onclick={async () => { patchDevice({ notifyBuilds: !device.notifyBuilds }); if (device.notifyBuilds) await ensurePermission(); catalog.pushWatch(); }}><span class="switch" class:on={device.notifyBuilds}></span></button>
      </label>
      {#if isAndroid}
        <label class="field">
          <span class="label">Check in the background every</span>
          <select id="hours" value={shared.checkHours} onchange={(e) => { patchShared({ checkHours: Number((e.currentTarget as HTMLSelectElement).value) }); catalog.pushWatch(); }}>
            {#each [1, 2, 3, 6, 12, 24] as h (h)}<option value={h}>{h} hour{h > 1 ? 's' : ''}</option>{/each}
          </select>
        </label>
        <div class="row wrap">
          <button class="btn small" onclick={async () => { await ensurePermission(); await Native.checkNow(); ui.say('Checking in the background — a notification follows if there is a new build', 'info'); }}><Icon name="refresh" size={18} />Check now in the background</button>
          <button class="btn small" onclick={() => Native.openSettings({ kind: 'notifications' })}><Icon name="bell" size={18} />Notification settings</button>
        </div>
        {#if bg?.at}<p class="small muted">Last background check: {fmtDateTime(bg.at)} · {bg.result}</p>{/if}
      {:else}
        <p class="small muted">On Windows Hangar checks every 30 minutes while it runs, from the tray icon too.</p>
      {/if}
      <div class="field">
        <span class="label">Default Quota reminders</span>
        <div class="row wrap">
          {#each [60, 30, 14, 7, 3, 1] as d (d)}
            <button class="btn small" class:primary={shared.remindDays.includes(d)} aria-pressed={shared.remindDays.includes(d)} onclick={() => patchShared({ remindDays: shared.remindDays.includes(d) ? shared.remindDays.filter((x) => x !== d) : [...shared.remindDays, d].sort((a, b) => b - a) })}>{d} d before</button>
          {/each}
        </div>
        <span class="small muted">For new entries; each entry can have its own.</span>
      </div>
      <button class="btn small" onclick={async () => { await ensurePermission(); await scheduleQuotaReminders(store.liveQuota); ui.say('Reminders scheduled', 'ok'); }}><Icon name="calendar" size={18} />Re-schedule reminders</button>
    </section>

    {#if isAndroid}
      <!-- ------------------------------------------------ Xiaomi -->
      <section class="panel stack" id="set-xiaomi">
        <h2><Icon name="phone" /> Xiaomi / HyperOS</h2>
        <p class="small muted">HyperOS stops background work unless you allow it. Do these two once on each Xiaomi device{dev ? ` (this is a ${dev.model})` : ''}.</p>
        <ol class="steps small">
          <li><b>Autostart</b>: tap the button, find <b>Hangar</b> and switch it on. (Or: Settings › Apps › Manage apps › Hangar › Autostart.)</li>
          <li><b>Battery saver › No restrictions</b>: tap the button, choose <b>No restrictions</b>. (Or: Settings › Apps › Manage apps › Hangar › Battery saver › No restrictions.)</li>
          <li>Optional: open Recent apps, long-press Hangar and tap the <b>lock</b> so HyperOS does not close it.</li>
        </ol>
        <div class="row wrap">
          <button class="btn" onclick={() => Native.openSettings({ kind: 'autostart' })}><Icon name="play" size={18} />Open Autostart</button>
          <button class="btn" onclick={async () => { await Native.openSettings({ kind: 'battery' }); setTimeout(async () => (dev = await Native.deviceInfo().catch(() => dev)), 4000); }}><Icon name="settings" size={18} />Open Battery saver</button>
        </div>
        {#if dev}<p class="small">Battery: {dev.ignoringBatteryOptimizations ? 'no restrictions ✓' : 'restricted — background checks may be late'}</p>{/if}

        <h3>Installing updates</h3>
        <p class="small">Install unknown apps for Hangar: <b>{dev?.canInstall ? 'allowed ✓' : 'not allowed yet'}</b></p>
        <ol class="steps small">
          <li>Tap <b>Allow installs</b> (HyperOS may show it as <b>Install unknown apps</b>).</li>
          <li>Switch on <b>Allow from this source</b>; accept the warning (HyperOS may count down before <b>OK</b> is enabled).</li>
          <li>Back in Hangar, tap <b>Update</b> on an app. HyperOS may scan the app first, then shows <b>Update</b>/<b>Install</b>.</li>
        </ol>
        <button class="btn" onclick={async () => { await Native.openInstallPermission(); setTimeout(async () => (dev = await Native.deviceInfo().catch(() => dev)), 4000); }}><Icon name="download" size={18} />Allow installs</button>
      </section>
    {/if}

    {#if isTauri}
      <section class="panel stack" id="set-windows">
        <h2><Icon name="windows" /> Windows</h2>
        <label class="row toggle">
          <span class="grow">Closing the window keeps Hangar in the tray (it keeps checking)</span>
          <button class="switch-hit" role="switch" aria-checked={device.closeToTray} aria-label="Keep running in the tray" onclick={() => { patchDevice({ closeToTray: !device.closeToTray }); setCloseToTray(device.closeToTray); }}><span class="switch" class:on={device.closeToTray}></span></button>
        </label>
        <p class="small muted">Right-click the tray icon for <b>Check for new builds</b> and <b>Quit Hangar</b>.</p>
      </section>
    {/if}

    <!-- ------------------------------------------------ Builds -->
    <section class="panel stack" id="set-builds">
      <h2><Icon name="builds" /> Builds</h2>
      <label class="field">
        <span class="label">Included Actions minutes a month</span>
        <input id="mins" type="number" min="0" step="100" value={shared.includedMinutes} onchange={(e) => { patchShared({ includedMinutes: Number((e.currentTarget as HTMLInputElement).value) || 2000 }); repos.loadMinutes(); }} />
        <span class="small muted">GitHub Free: 2,000. Pro: 3,000.</span>
      </label>
      <div class="small muted">Repos marked “should be private”: {shared.shouldBePrivate.length ? shared.shouldBePrivate.map((r) => r.split('/')[1]).join(', ') : 'none yet — mark them in Builds'}</div>
    </section>

    <!-- ------------------------------------------------ Hidden -->
    <section class="panel stack" id="set-hidden">
      <h2><Icon name="eyeoff" /> Hidden on this device</h2>
      {#if store.me.hidden.length}
        <ul class="hidden">
          {#each store.me.hidden as id (id)}
            {@const a = catalog.byId(id)}
            <li class="row"><span class="grow">{a?.name || id}</span><button class="btn small" onclick={() => store.toggleHidden(id)}><Icon name="eye" size={18} />Show</button></li>
          {/each}
        </ul>
      {:else}
        <p class="small muted">Nothing hidden. Use “Hide on this device” on an app.</p>
      {/if}
      <label class="row toggle">
        <span class="grow">Show hidden apps in the list (dimmed)</span>
        <button class="switch-hit" role="switch" aria-checked={device.showHidden} aria-label="Show hidden apps" onclick={() => patchDevice({ showHidden: !device.showHidden })}><span class="switch" class:on={device.showHidden}></span></button>
      </label>
    </section>

    <section class="panel stack" id="set-about">
      <h2><Icon name="info" /> About</h2>
      <div class="facts">
        <div><span class="label">Hangar</span><b>{__APP_VERSION__}</b></div>
        <div><span class="label">Running on</span><b>{platformName}</b></div>
        <div><span class="label">Last scan</span><b>{device.lastScan ? fmtDateTime(device.lastScan) : '—'}</b></div>
      </div>
      <button class="btn small" onclick={() => openExternal('https://github.com/bmonte777/variousapps/releases/tag/hangar-latest')}><Icon name="external" size={18} />Hangar’s release page</button>
    </section>
  </div>
</div>

<style>
  .page {
    height: 100%;
  }
  .cols {
    padding: 14px 14px 40px;
    display: grid;
    grid-template-columns: 1fr;
    gap: 14px;
    max-width: 1200px;
  }
  :global(.wide) .cols {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }
  :global(.wide) .span2 {
    grid-column: 1 / -1;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .toggle {
    min-height: 44px;
  }
  .checks,
  .hidden {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .checks li {
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 8px;
    align-items: baseline;
  }
  .howto summary {
    min-height: 44px;
    display: flex;
    align-items: center;
    cursor: pointer;
  }
  .howto .steps {
    margin: 6px 0 12px;
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 10px;
  }
  .theme {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 12px;
    min-height: 44px;
    text-align: left;
    background: var(--surface2);
    color: var(--text);
    border: 1.5px solid var(--line);
    border-radius: var(--radius);
  }
  .theme.on {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent);
  }
  .theme b {
    font-size: 16px;
  }
  .sw {
    display: flex;
    width: 100%;
    height: 14px;
  }
  .sw i {
    flex: 1;
  }
</style>
