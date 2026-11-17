<script lang="ts">
  import { onDestroy } from 'svelte';
  import mark from '../assets/mark-inline.svg?raw';
  import { connect, app, setTheme } from '../lib/store.svelte.ts';
  import { parsePairing, normaliseUrl } from '../lib/pairing.ts';
  import { startScanner } from '../lib/qr.ts';
  import { isTauri } from '../lib/platform.ts';
  import Icon from './Icon.svelte';

  let mode = $state<'code' | 'scan' | 'manual'>(isTauri ? 'code' : 'scan');
  let code = $state('');
  let url = $state('');
  let key = $state('');
  let busy = $state(false);
  let err = $state('');
  let video = $state<HTMLVideoElement>();
  let stop: (() => void) | null = null;

  async function go(c: { url: string; key: string; name: string } | null) {
    if (!c) {
      err = 'That is not a SextantTours pairing code. Copy it again from WordPress → SextantTours → App connection.';
      return;
    }
    busy = true;
    err = '';
    const e = await connect(c);
    busy = false;
    if (e) err = e;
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
    <label class="st-field"><span>Website address</span><input bind:value={url} placeholder="https://sextanttours.com" inputmode="url" /></label>
    <label class="st-field"><span>App key</span><input class="mono" bind:value={key} placeholder="stk_…" /></label>
    <button class="st-btn st-btn--primary" disabled={busy || !url || !key} onclick={() => go({ url: normaliseUrl(url), key: key.trim(), name: 'SextantTours' })}>{busy ? 'Connecting…' : 'Connect'}</button>
  {/if}
  {#if busy}<p>Connecting…</p>{/if}
  {#if err}<div class="warnbox errbox"><b>{err}</b></div>{/if}
  <button class="st-mode" style="align-self:center" aria-label="Switch day or night mode" onclick={() => setTheme(app.theme === 'day' ? 'night' : 'day')}>
    <span class="st-mode__day"><Icon name="sun" /></span><span class="st-mode__night"><Icon name="moon" /></span>
  </button>
</div>
