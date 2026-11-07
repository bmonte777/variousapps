<script lang="ts">
  import { app, dismissToast } from '../lib/state.svelte';
  import Icon from './Icon.svelte';
</script>

<div class="toasts" role="status" aria-live="polite">
  {#each app.toasts as t (t.id)}
    <div class="toast {t.tone}">
      <Icon name={t.tone === 'error' ? 'alert' : t.tone === 'ok' ? 'check' : 'info'} size={16} />
      <span>{t.text}</span>
      {#if t.action}
        <button class="act" onclick={() => { t.action?.run(); dismissToast(t.id); }}>{t.action.label}</button>
      {/if}
      <button class="x" onclick={() => dismissToast(t.id)} aria-label="Dismiss"><Icon name="x" size={13} /></button>
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    left: 50%;
    bottom: 18px;
    transform: translateX(-50%);
    z-index: 400;
    display: grid;
    gap: 8px;
    justify-items: center;
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: min(560px, calc(100vw - 32px));
    padding: 8px 8px 8px 14px;
    border-radius: 999px;
    background: var(--text);
    color: var(--bg);
    font-size: 13px;
    box-shadow: var(--shadow);
    animation: rise 160ms ease-out;
  }
  .toast.error {
    border-radius: 12px;
    background: var(--danger);
    color: #fff;
  }
  .toast.ok :global(svg) {
    color: color-mix(in srgb, var(--ok) 70%, var(--bg));
  }
  .act {
    border: none;
    background: color-mix(in srgb, var(--bg) 18%, transparent);
    color: inherit;
    font-weight: 650;
    padding: 4px 10px;
    border-radius: 12px;
    white-space: nowrap;
  }
  .x {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: none;
    border-radius: 50%;
    background: none;
    color: inherit;
    opacity: 0.7;
  }
  @keyframes rise {
    from {
      transform: translateY(8px);
      opacity: 0;
    }
  }
</style>
