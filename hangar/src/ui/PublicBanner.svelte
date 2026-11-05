<script lang="ts">
  import { repos } from '../lib/repos.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
</script>

{#each repos.leftPublic as r (r.full_name)}
  <div class="banner" role="alert">
    <Icon name="warn" />
    <div class="grow">
      <b>{r.name} is still public.</b> You marked it “should be private”.
    </div>
    <button class="btn small" disabled={!!repos.busy[r.full_name]} onclick={() => repos.setVisibility(r.full_name, false)}><Icon name="lock" size={18} />Make private</button>
    {#if ui.tab !== 'builds'}<span class="sr">See Builds for all repos</span>{/if}
  </div>
{/each}

<style>
  .banner {
    flex-wrap: wrap;
    align-items: center;
  }
  .banner .btn {
    background: #fff;
    color: #8b1d14;
    border-color: #fff;
  }
</style>
