<script lang="ts">
  import { ui } from '../lib/ui.svelte';
</script>

{#if ui.toast}
  <div class="toast {ui.toast.kind}" role="status">{ui.toast.text}</div>
{/if}

<style>
  .toast {
    position: fixed;
    z-index: 90;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(var(--nav-h) + var(--safe-bottom) + 14px);
    max-width: min(560px, calc(100vw - 32px));
    padding: 12px 16px;
    border-radius: var(--radius);
    background: var(--bar-bg);
    color: var(--bar-fg);
    border: 1.5px solid var(--line-strong);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
    font-size: 15px;
  }
  .toast.ok {
    border-color: var(--ok);
  }
  .toast.error {
    border-color: var(--fail);
    background: var(--fail);
    color: #fff;
  }
  :global(.wide) .toast {
    bottom: 20px;
  }
</style>
