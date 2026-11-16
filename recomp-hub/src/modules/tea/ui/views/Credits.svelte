<script lang="ts">
  // Who took each photo (Wikimedia Commons), as in Steep's Settings › Photo credits.
  import { settings } from '../../../../lib/settings.svelte';
  import { openExternal } from '../../../../lib/platform';
  import { L } from '../../../../lib/tr.svelte';
  import { teaName, TEAS } from '../../lib/teas';
  import PageHead from '../PageHead.svelte';
  import Thumb from '../Thumb.svelte';

  const withPhoto = TEAS.filter((t) => t.photo);
  function open(e: MouseEvent, url: string) {
    e.preventDefault();
    void openExternal(url);
  }
</script>

<div class="page">
  <PageHead title={L('Photo credits')} back />
  <p class="small muted" style="margin:0">{L('All photos come from Wikimedia Commons. Public-domain and CC0 photos are marked; the rest are free licences that ask for the author to be named.')}</p>
  <ul class="credits">
    {#each withPhoto as t (t.id)}
      <li class="card flat">
        <Thumb tea={t} />
        <span class="ct">
          <b>{teaName(t, settings.lang)}{#if t.photo!.publicDomain}<span class="pd">{L('PUBLIC DOMAIN')}</span>{/if}</b>
          {t.photo!.author} · {t.photo!.license} · <a href={t.photo!.source} onclick={(e) => open(e, t.photo!.source)}>{L('source')}</a>
        </span>
      </li>
    {/each}
  </ul>
</div>
