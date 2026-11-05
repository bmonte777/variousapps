<script lang="ts">
  import { ui } from '../lib/ui.svelte';
</script>

{#if ui.confirm}
  {@const c = ui.confirm}
  <div class="scrim" role="presentation" onclick={() => c.resolve(false)}></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="cf-title">
    <h2 id="cf-title">{c.title}</h2>
    <p>{c.text}</p>
    <div class="row end">
      <button class="btn" onclick={() => c.resolve(false)}>Cancel</button>
      <button class="btn {c.danger ? 'danger' : 'primary'}" onclick={() => c.resolve(true)}>{c.ok}</button>
    </div>
  </div>
{/if}

<style>
  .scrim {
    position: fixed;
    inset: 0;
    background: var(--scrim);
    z-index: 80;
  }
  .sheet {
    position: fixed;
    z-index: 81;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(440px, calc(100vw - 32px));
    background: var(--surface);
    color: var(--text);
    border: 2px solid var(--line-strong);
    border-radius: var(--radius);
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
  }
  p {
    margin: 0;
    color: var(--muted);
  }
  .end {
    justify-content: flex-end;
    flex-wrap: wrap;
  }
</style>
