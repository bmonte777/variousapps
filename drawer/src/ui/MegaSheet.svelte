<script lang="ts">
  import { closeDialog, megaSignedIn, msg } from '../lib/app.svelte';
  import * as mg from '../lib/mega';
  import Icon from './Icon.svelte';

  let email = $state('');
  let password = $state('');
  let code = $state('');
  let askCode = $state(false);
  let busy = $state(false);
  let problem = $state('');

  async function submit(e: Event) {
    e.preventDefault();
    if (busy) return;
    busy = true;
    problem = '';
    try {
      const r = await mg.login(email, password, askCode ? code : undefined);
      password = '';
      await megaSignedIn(r.session, r.user);
    } catch (err) {
      if (err instanceof mg.MegaCodeNeeded) {
        askCode = true;
        code = '';
        if (err.rejected) problem = err.message;
      } else problem = msg(err);
    } finally {
      busy = false;
    }
  }
</script>

<form class="sheet" aria-label="Sign in to MEGA" onsubmit={submit}>
  <h2>Sign in to MEGA</h2>
  <div class="field"><label for="me">MEGA email</label><input id="me" class="input" type="email" bind:value={email} autocomplete="username" required disabled={askCode} /></div>
  <div class="field"><label for="mp">Password</label><input id="mp" class="input" type="password" bind:value={password} autocomplete="current-password" required disabled={askCode} /></div>
  {#if askCode}
    <div class="field">
      <label for="mc">Two-factor code</label>
      <input id="mc" class="input num" inputmode="numeric" maxlength="8" bind:value={code} autocomplete="one-time-code" required />
    </div>
    <p>Your account has two-factor sign-in on. Type the 6-digit code from your authenticator app. MEGA does not send it by email or text.</p>
  {:else}
    <p>Drawer sends your password to MEGA once, keeps only the session key it gets back, and never saves the password. Your files stay encrypted on MEGA; Drawer decrypts them on this device.</p>
  {/if}
  {#if problem}<p role="alert" style="color:var(--danger)">{problem}</p>{/if}
  <div class="row-btns">
    <button type="button" class="btn" onclick={closeDialog}>Cancel</button>
    <button class="btn primary" type="submit" disabled={busy}>{#if busy}Signing in…{:else}<Icon name="cloud" size={18} /> Sign in{/if}</button>
  </div>
</form>
