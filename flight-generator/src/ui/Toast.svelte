<script lang="ts">
  import { ui } from '../lib/state.svelte.ts';
</script>

{#if ui.toast}
  <div class="toast fade-in" class:warn={ui.toastKind === 'warn'} role="status">{ui.toast}</div>
{/if}

<style>
  .toast {
    position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(84px + env(safe-area-inset-bottom)); z-index: 80;
    max-width: min(560px, calc(100vw - 24px)); padding: 11px 16px; border-radius: var(--radius);
    background: var(--text); color: var(--surface); font-size: 14px; font-weight: 600; box-shadow: 0 10px 30px rgba(0,0,0,.25);
  }
  .toast.warn { background: var(--warn); color: #111; }
  @media (min-width: 900px) { .toast { bottom: 24px; } }
</style>
