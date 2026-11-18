<script lang="ts">
  import { app, sync, disconnect, setTheme, save, refreshBusiness } from '../lib/store.svelte.ts';
  import { openExternal, platformName } from '../lib/platform.ts';
  import { notify } from '../lib/notify.ts';
  import Icon from './Icon.svelte';
  let confirmOff = $state(false);
  const waiting = $derived(app.outbox.length);
</script>

<div class="screen" style="max-width:820px">
  <div class="screen__head"><h1>Settings</h1></div>

  <div class="st-card" style="display:flex;flex-direction:column;gap:14px">
    <div class="st-label">Website</div>
    <dl class="kv">
      <dt>Site</dt><dd>{app.conn?.name}</dd>
      <dt>Address</dt><dd class="mono">{app.conn?.url}</dd>
      {#if app.conn?.auth}<dt>Sign-in</dt><dd>Username and password saved (Live Link)</dd>{/if}
      <dt>Last sync</dt><dd>{app.lastSync ? new Date(app.lastSync).toLocaleString('en-GB') : 'Never'}</dd>
      <dt>Waiting</dt><dd>{waiting ? `${waiting} change${waiting === 1 ? '' : 's'} to send` : 'Everything is on the website'}</dd>
      {#if app.error}<dt>Problem</dt><dd style="color:var(--danger)">{app.error}</dd>{/if}
    </dl>
    <div class="actions">
      <button class="st-btn st-btn--primary st-btn--sm" onclick={() => sync()}><Icon name="sync" />Sync now</button>
      <button class="st-btn st-btn--outline st-btn--sm" onclick={() => { sync(true); refreshBusiness(); }}>Reload everything</button>
      <button class="st-btn st-btn--ghost st-btn--sm" onclick={() => app.conn && openExternal(app.conn.url + '/wp-admin/admin.php?page=sextant')}>Open WordPress</button>
    </div>
  </div>

  <div class="st-card" style="display:flex;flex-direction:column;gap:14px">
    <div class="st-label">Display</div>
    <div class="st-seg" role="group" aria-label="Theme">
      <button aria-pressed={app.theme === 'night'} onclick={() => setTheme('night')}>Night</button>
      <button aria-pressed={app.theme === 'day'} onclick={() => setTheme('day')}>Day</button>
    </div>
    <div class="st-label" style="margin-top:6px">Alerts</div>
    <label class="st-check"><input type="checkbox" bind:checked={app.notifications} onchange={save} /> <span style="flex:1">Notify me about new website bookings and requests</span></label>
    <button class="st-btn st-btn--ghost st-btn--sm" style="align-self:flex-start" onclick={() => notify('SextantTours Desk', 'Notifications are working.')}>Send a test notification</button>
    <label class="st-field"><span>Check the website every</span>
      <select bind:value={app.autoSync} onchange={save}>
        <option value={30}>30 seconds</option><option value={60}>1 minute</option><option value={300}>5 minutes</option><option value={900}>15 minutes</option>
      </select>
    </label>
  </div>

  <div class="st-card" style="display:flex;flex-direction:column;gap:12px">
    <div class="st-label">Business details on receipts</div>
    <dl class="kv">
      <dt>Name</dt><dd>{app.business?.name || '—'}</dd>
      <dt>Address</dt><dd>{app.business?.address || '—'}</dd>
      <dt>NIF</dt><dd>{app.business?.tax_id || '—'}</dd>
      <dt>Phone</dt><dd>{app.business?.phone || '—'}</dd>
      <dt>Email</dt><dd>{app.business?.email || '—'}</dd>
    </dl>
    <p class="st-muted" style="margin:0;font-size:13.5px">Change these in WordPress → SextantTours → Settings → Business, then tap Reload everything.</p>
  </div>

  <div class="st-card" style="display:flex;flex-direction:column;gap:12px">
    <div class="st-label">This device</div>
    <dl class="kv"><dt>App</dt><dd>SextantTours Desk {__APP_VERSION__} · {platformName}</dd></dl>
    {#if confirmOff}
      <div class="warnbox"><b>Disconnect this device?</b><span>{waiting ? `${waiting} change(s) have not reached the website yet and will be lost. ` : ''}You can pair again any time.</span>
        <div class="actions"><button class="st-btn st-btn--outline st-btn--sm" style="color:var(--danger)" onclick={disconnect}>Disconnect</button><button class="st-btn st-btn--ghost st-btn--sm" onclick={() => (confirmOff = false)}>Keep</button></div></div>
    {:else}
      <button class="st-btn st-btn--ghost st-btn--sm" style="align-self:flex-start" onclick={() => (confirmOff = true)}>Disconnect from the website</button>
    {/if}
  </div>
</div>
