<script lang="ts">
  // The user guide inside the app (Settings › About): the bundled page in a full-screen panel, in
  // the chosen language and display mode, with Save a copy (a file you can keep or share).
  import { GUIDE_FILE, loadGuide } from '../lib/guide';
  import { saveFile } from '../lib/platform';
  import { settings } from '../lib/settings.svelte';
  import { L } from '../lib/tr.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let { onclose }: { onclose: () => void } = $props();
  const html = $derived(loadGuide(settings.lang, ui.night ? 'night' : 'day'));
  // shown above everything (the tab bar and side panel too): the panel moves to the page's body
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }
  async function save() {
    try {
      const where = await saveFile(GUIDE_FILE, await loadGuide(settings.lang, 'auto'), 'text/html');
      ui.say(L('Saved: {0}', where), 'ok');
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') ui.say((e as Error).message, 'error');
    }
  }
</script>

<div class="guide" use:portal role="dialog" aria-modal="true" aria-label={L('User guide')}>
  <div class="bar">
    <button class="iconbtn" onclick={onclose} aria-label={L('Close')}><Icon name="close" /></button>
    <b class="grow">{L('User guide')}</b>
    <button class="btn small" onclick={save}><Icon name="download" size={18} /> {L('Save a copy')}</button>
  </div>
  {#await html}
    <div class="card loading" style="margin:16px"><span class="spinner" aria-hidden="true"></span></div>
  {:then doc}
    <iframe title={L('User guide')} srcdoc={doc}></iframe>
  {/await}
</div>

<style>
  .guide {
    position: fixed;
    inset: 0;
    z-index: 500;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: calc(8px + env(safe-area-inset-top)) 12px 8px;
    border-bottom: 1px solid var(--line);
    background: var(--surface-solid);
  }
  iframe {
    flex: 1;
    width: 100%;
    border: 0;
    background: var(--bg);
  }
</style>
