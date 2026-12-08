<script lang="ts">
  import { engine } from '../lib/engine';
  import { recheckPermission } from '../lib/app.svelte';
  import Icon from './Icon.svelte';
  let checking = $state(false);
  async function check() {
    checking = true;
    await recheckPermission();
    checking = false;
  }
</script>

<main class="gate">
  <div class="gate-in">
    <Icon name="shield" size={44} />
    <h1>Drawer needs access to all your files</h1>
    <p>Android keeps each app out of the rest of your storage unless you switch on “All files access” for it. Without it Drawer can’t see Documents, Downloads, your SD card or a USB drive.</p>
    <p>Tap the button, find <b>Drawer</b> in the list and switch it on. Then come back here.</p>
    <button class="btn primary" onclick={() => void engine.openAllFilesSettings()}><Icon name="external" size={18} /> Open the setting</button>
    <button class="btn" disabled={checking} onclick={check}>{checking ? 'Checking…' : 'I’ve switched it on'}</button>
  </div>
</main>
