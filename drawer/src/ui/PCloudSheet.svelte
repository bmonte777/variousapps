<script lang="ts">
  import { app, closeDialog, pcloudSignedIn, msg } from '../lib/app.svelte';
  import * as pc from '../lib/pcloud';
  import Icon from './Icon.svelte';

  let tab = $state<'login' | 'token'>('login');
  let email = $state('');
  let password = $state('');
  let code = $state('');
  let token = $state('');
  let pending = $state<pc.CodeNeeded | null>(null);
  let busy = $state(false);
  let problem = $state('');
  let info = $state('');

  function wantsCode(e: pc.CodeNeeded, fresh: boolean) {
    pending = e;
    code = '';
    problem = e.rejected ? `pCloud did not accept that code (${e.pcloudMessage}). Check it, or send a new one.` : '';
    info = fresh ? 'Asked pCloud for a new code.' : '';
  }

  /** Signs in again without a code, so pCloud sends a fresh one. */
  async function resend() {
    if (busy || !pending) return;
    busy = true;
    problem = '';
    try {
      const r = await pc.login(email, password, { onlyHost: pending.host });
      await pcloudSignedIn(r.auth, r.user);
    } catch (err) {
      if (err instanceof pc.CodeNeeded) wantsCode(err, true);
      else problem = msg(err);
    } finally {
      busy = false;
    }
  }

  async function submit(e: Event) {
    e.preventDefault();
    busy = true;
    problem = '';
    info = '';
    try {
      const r = tab === 'login' ? await pc.login(email, password, { code, pending }) : await pc.loginWithToken(token);
      await pcloudSignedIn(r.auth, r.user);
    } catch (err) {
      if (err instanceof pc.CodeNeeded) wantsCode(err, false);
      else problem = msg(err);
    } finally {
      busy = false;
    }
  }
</script>

<form class="sheet" aria-label="Sign in to pCloud" onsubmit={submit}>
  <h2>Sign in to pCloud</h2>
  <div class="seg" role="tablist" aria-label="How to sign in">
    <button type="button" role="tab" aria-selected={tab === 'login'} class:on={tab === 'login'} onclick={() => (tab = 'login')}>Email and password</button>
    <button type="button" role="tab" aria-selected={tab === 'token'} class:on={tab === 'token'} onclick={() => (tab = 'token')}>Access token</button>
  </div>
  {#if tab === 'login'}
    <div class="field"><label for="pe">pCloud email</label><input id="pe" class="input" type="email" bind:value={email} autocomplete="username" required /></div>
    <div class="field"><label for="pp">Password</label><input id="pp" class="input" type="password" bind:value={password} autocomplete="current-password" required /></div>
    {#if pending}
      <div class="field"><label for="pc">Verification code</label><input id="pc" class="input num" inputmode="numeric" bind:value={code} autocomplete="one-time-code" required /></div>
      <p>
        {#if pending.twoFactor}
          pCloud sends this code by text message, or as a notification in pCloud on a device where you are already signed in. It is not sent by email.
        {:else}
          pCloud emails this code to your address. Check the spam folder too, and wait a minute before asking for another: each new code cancels the one before.
        {/if}
      </p>
      <button type="button" class="btn" onclick={resend} disabled={busy}>Send a new code</button>
    {/if}
    <p>Drawer sends your password to pCloud once, keeps only the access key it gets back, and never saves the password.</p>
  {:else}
    <div class="field"><label for="pt">Access token</label><input id="pt" class="input" type="password" bind:value={token} autocomplete="off" spellcheck="false" required /></div>
    <p>Use this if you sign in to pCloud with Google, Apple or Facebook, or if the emailed code never arrives. Paste a pCloud access token or auth key.</p>
  {/if}
  {#if info}<p role="status">{info}</p>{/if}
  {#if problem}<p role="alert" style="color:var(--danger)">{problem}</p>{/if}
  <div class="row-btns">
    <button type="button" class="btn" onclick={closeDialog}>Cancel</button>
    <button class="btn primary" type="submit" disabled={busy}>{#if busy}Signing in…{:else}<Icon name="cloud" size={18} /> Sign in{/if}</button>
  </div>
</form>
