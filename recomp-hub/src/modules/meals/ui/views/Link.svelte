<script lang="ts">
  // Paste a recipe link: the page is fetched on this device and its recipe data (schema.org, which
  // most recipe sites have) fills the Add recipe form, where the rules check runs before you save.
  import { http } from '../../../../lib/platform';
  import { L } from '../../../../lib/tr.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { editor } from '../../lib/editor.svelte';
  import { findRecipe, pageDraft } from '../../lib/schema';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';

  let url = $state('');
  let busy = $state(false);
  let error = $state('');
  async function read(e?: Event) {
    e?.preventDefault();
    let u = url.trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    busy = true;
    error = '';
    try {
      const res = await http(u, { headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) RecompHub' }, timeoutMs: 30000 });
      if (!res.ok) {
        error = L('The page didn’t open (error {0}). Check the link.', res.status);
        return;
      }
      const r = findRecipe(res.text);
      if (!r || !r.ingredients.length) {
        error = L('No recipe data on that page. Type it in with Add recipe instead.');
        return;
      }
      editor.start({ draft: pageDraft(r, u) });
      ui.back();
      ui.go('edit');
    } catch {
      error = L('The page didn’t open. Check the link and your connection.');
    } finally {
      busy = false;
    }
  }
</script>

<div class="page meals-edit">
  <PageHead title={L('Paste a recipe link')} sub={L('Most recipe sites work')} back />
  <form class="card" onsubmit={read}>
    <label class="field"><span>{L('Recipe page address')}</span>
      <input type="text" inputmode="url" autocomplete="off" placeholder="https://…" bind:value={url} />
    </label>
    <button class="btn primary" type="submit" disabled={busy || !url.trim()}><Icon name="globe" size={18} /> {busy ? L('Reading the page…') : L('Read the recipe')}</button>
    {#if error}<p class="warn small" role="alert" style="margin:0">{error}</p>{/if}
    <p class="tiny muted" style="margin:0">{L('The page is read on this device. You check the recipe on the form before it is saved.')}</p>
  </form>
</div>
