<script lang="ts">
  // Settings › Meals: the one setup Discover needs — paste the free Spoonacular key once (kept on
  // this device only, never synced) — the quota meter and the saved searches.
  import { openExternal } from '../../../lib/platform';
  import { L } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import { discover } from '../lib/discover.svelte';
  import { mine } from '../lib/mine.svelte';
  import { SPOON_CONSOLE } from '../lib/spoon';
  import { ui } from '../lib/ui.svelte';
  import Quota from './Quota.svelte';

  let key = $state(discover.key);
  let show = $state(false);
  let cached = $state(discover.cacheSize());
  function save() {
    discover.setKey(key);
    hub.say(key.trim() ? L('Spoonacular key saved on this device') : L('Spoonacular key removed'), 'ok');
  }
  function clear() {
    discover.clearCache();
    cached = 0;
  }
</script>

<section class="card meals meals-settings" style="--mod:var(--m-meals)">
  <h2 class="display">{L('Meals')}</h2>
  <span class="label">{L('Discover (Spoonacular)')}</span>
  <p class="small" style="margin:0">{L('Get a free key at spoonacular.com (sign up, Free plan, copy the key from Profile) and paste it here once.')}
    <button class="linkbtn" type="button" onclick={() => openExternal(SPOON_CONSOLE)}>spoonacular.com</button></p>
  <div class="row" style="gap:8px">
    <input class="grow" type={show ? 'text' : 'password'} autocomplete="off" spellcheck="false" placeholder={L('Spoonacular key')} bind:value={key} />
    <button class="iconbtn" type="button" aria-label={show ? L('Hide') : L('Show')} onclick={() => (show = !show)}><Icon name="key" size={18} /></button>
  </div>
  <div class="row wrap" style="gap:8px">
    <button class="btn primary small" type="button" disabled={key.trim() === discover.key} onclick={save}><Icon name="check" size={18} /> {L('Save key')}</button>
    {#if discover.key}<button class="btn small ghost" type="button" onclick={() => { key = ''; save(); }}>{L('Remove key')}</button>{/if}
    <button class="btn small" type="button" onclick={() => { hub.go('meals'); ui.go('discover'); }}><Icon name="search" size={18} /> {L('Open Discover')}</button>
  </div>
  <span class="tiny muted">{L('The key stays on this device: it is never synced, exported or put in a Gist. Without it, everything else in Meals works.')}</span>
  {#if discover.key}<Quota />{/if}
  <div class="row wrap" style="gap:8px;align-items:center">
    <span class="tiny muted grow">{L('Saved searches: {0} (they open without using points) · Your recipes: {1}', cached, mine.list().length)}</span>
    <button class="btn small ghost" type="button" disabled={!cached} onclick={clear}>{L('Clear saved searches')}</button>
  </div>
</section>
