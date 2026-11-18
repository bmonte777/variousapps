<script lang="ts">
  import { onDestroy } from 'svelte';
  import mark from '../assets/mark-inline.svg?raw';
  import { connect, app, setTheme } from '../lib/store.svelte.ts';
  import { parsePairing, normaliseUrl, isPcOnly } from '../lib/pairing.ts';
  import { startScanner } from '../lib/qr.ts';
  import { isTauri, isAndroid } from '../lib/platform.ts';
  import type { Connection } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  let mode = $state<'code' | 'scan' | 'manual'>(isTauri ? 'code' : 'scan');
  let code = $state('');
  let url = $state('');
  let key = $state('');
  let user = $state('');
  let pass = $state('');
  let needsLogin = $state(false);
  let pcOnly = $state<Connection | null>(null);
  let busy = $state(false);
  let err = $state('');
  let video = $state<HTMLVideoElement>();
  let stop: (() => void) | null = null;

  async function go(c: Connection | null) {
    if (!c) {
      err = 'That is not a SextantTours pairing code. Copy it again from WordPress → SextantTours → App connection.';
      return;
    }
    busy = true;
    err = '';
    pcOnly = null;
    const e = await connect(c);
    busy = false;
    if (e) {
      err = e;
      if (isAndroid && isPcOnly(c.url)) pcOnly = c;
    }
  }
  /** The scanned code points at the PC; let the person type the Live Link details on the phone instead. */
  function typeLiveLink() {
    if (!pcOnly) return;
    key = pcOnly.key;
    url = '';
    needsLogin = true;
    err = '';
    pcOnly = null;
    mode = 'manual';
  }
  function manual() {
    const c: Connection = { url: normaliseUrl(url), key: key.trim(), name: 'SextantTours' };
    if (needsLogin && (user.trim() || pass)) c.auth = user.trim() + ':' + pass;
    void go(c);
  }
  async function scan() {
    err = '';
    mode = 'scan';
    await Promise.resolve();
    try {
      if (!video) return;
      stop = await startScanner(video, (text) => {
        stop?.();
        stop = null;
        void go(parsePairing(text));
      });
    } catch {
      err = 'The camera is not available. Allow camera access, or paste the pairing code instead.';
      mode = 'code';
    }
  }
  function stopScan() {
    stop?.();
    stop = null;
  }
  onDestroy(stopScan);
  $effect(() => {
    if (mode === 'scan' && video && !stop) void scan();
    if (mode !== 'scan') stopScan();
  });
</script>

<div class="connect">
  <div class="connect__mark">{@html mark}</div>
  <h1>Connect your website</h1>
  <p>Open WordPress → SextantTours → App connection on your computer. Scan the square, or copy the pairing code.</p>
  <div class="st-seg" role="group" aria-label="How to connect" style="align-self:center">
    {#if !isTauri}<button aria-pressed={mode === 'scan'} onclick={() => (mode = 'scan')}><Icon name="qr" /> Scan</button>{/if}
    <button aria-pressed={mode === 'code'} onclick={() => (mode = 'code')}>Paste code</button>
    <button aria-pressed={mode === 'manual'} onclick={() => (mode = 'manual')}>Address and key</button>
  </div>

  {#if mode === 'scan'}
    <video class="video" bind:this={video} muted playsinline></video>
  {:else if mode === 'code'}
    <label class="st-field"><span>Pairing code</span><textarea class="mono" rows="4" bind:value={code} placeholder="SEXTANT1:…"></textarea></label>
    <button class="st-btn st-btn--primary" disabled={busy || !code.trim()} onclick={() => go(parsePairing(code))}>{busy ? 'Connecting…' : 'Connect'}</button>
  {:else}
    <label class="st-field"><span>Website address</span><input bind:value={url} placeholder={needsLogin ? 'https://your-site.localsite.io' : 'https://sextanttours.com'} inputmode="url" autocapitalize="off" autocorrect="off" /></label>
    <label class="st-field"><span>App key</span><input class="mono" bind:value={key} placeholder="stk_…" autocapitalize="off" autocorrect="off" /></label>
    <label class="st-check login-toggle"><input type="checkbox" bind:checked={needsLogin} /><span>This address asks for a username and password (Local Live Link)</span></label>
    {#if needsLogin}
      <div class="login-grid">
        <label class="st-field"><span>Username</span><input bind:value={user} autocapitalize="off" autocorrect="off" autocomplete="off" /></label>
        <label class="st-field"><span>Password</span><input bind:value={pass} autocapitalize="off" autocorrect="off" autocomplete="off" /></label>
      </div>
      <p class="hint">In the Local app, click the site and the arrow next to Live Link to see these three details.</p>
    {/if}
    <button class="st-btn st-btn--primary" disabled={busy || !url || !key} onclick={manual}>{busy ? 'Connecting…' : 'Connect'}</button>
  {/if}
  {#if busy}<p>Connecting…</p>{/if}
  {#if err}<div class="warnbox errbox"><b>{err}</b>
    {#if pcOnly}<button class="st-btn st-btn--outline st-btn--sm pc-btn" onclick={typeLiveLink}>Type the Live Link details on this phone instead</button>{/if}
  </div>{/if}
  <button class="st-mode" style="align-self:center" aria-label="Switch day or night mode" onclick={() => setTheme(app.theme === 'day' ? 'night' : 'day')}>
    <span class="st-mode__day"><Icon name="sun" /></span><span class="st-mode__night"><Icon name="moon" /></span>
  </button>
</div>

<style>
  .login-toggle{margin-top:2px;text-align:left}
  .login-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .hint{font-size:13.5px;color:var(--ink-muted);margin:-4px 0 0;text-align:left}
  .pc-btn{margin-top:10px;display:flex;width:100%;justify-content:center}
</style>
