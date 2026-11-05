<script lang="ts">
  import type { Flight } from '../lib/engine/generate.ts';
  import { VERSION } from '../lib/actions.ts';
  import { passportHtml } from '../lib/passport.ts';
  import { saveFile } from '../lib/platform.ts';
  import { settings, ui } from '../lib/state.svelte.ts';
  import Icon from './Icon.svelte';

  let { flight }: { flight: Flight } = $props();
  const night = $derived(document.documentElement.dataset.mode === 'night');
  const html = $derived(passportHtml(flight, night ? 'dark' : 'day', VERSION));
  void settings;

  async function save() {
    const where = await saveFile(`passport_${flight.dep.icao}-${flight.arr.icao}.html`, html, 'text/html');
    if (where) ui.say(`Passport saved — ${where}`);
  }
</script>

<div class="pp" role="dialog" aria-modal="true" aria-label="Flight passport">
  <header>
    <button class="btn ghost" onclick={() => (ui.passport = null)}><Icon name="close" size={18} /> Close</button>
    <span class="grow"></span>
    <span class="tiny muted">Switch Day · Dark · Night on the page itself</span>
    <button class="btn" onclick={save}><Icon name="pdf" size={18} /> Save page</button>
  </header>
  <iframe title="Passport" srcdoc={html}></iframe>
</div>

<style>
  .pp { position: fixed; inset: 0; z-index: 60; background: var(--bg); display: flex; flex-direction: column; padding-top: env(safe-area-inset-top); }
  header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--line); background: var(--surface); flex-wrap: wrap; }
  iframe { flex: 1; width: 100%; border: 0; background: #e9e4d8; }
</style>
