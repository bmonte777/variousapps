<script lang="ts">
  import { onMount } from 'svelte';

  let {
    title,
    message = '',
    confirm,
    cancel = 'Cancel',
    danger = false,
    input = undefined,
    placeholder = '',
    onconfirm,
    oncancel,
  }: {
    title: string;
    message?: string;
    confirm: string;
    cancel?: string;
    danger?: boolean;
    input?: string;
    placeholder?: string;
    onconfirm: (value?: string) => void;
    oncancel: () => void;
  } = $props();

  let value = $state(input ?? '');
  let field = $state<HTMLInputElement | null>(null);
  let confirmBtn = $state<HTMLButtonElement | null>(null);

  onMount(() => {
    if (field) field.focus();
    else confirmBtn?.focus();
  });

  function submit(e: Event) {
    e.preventDefault();
    if (input !== undefined && !value.trim()) return;
    onconfirm(input !== undefined ? value : undefined);
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim" onclick={oncancel} onkeydown={(e) => e.key === 'Escape' && oncancel()}>
  <form class="dialog" role="dialog" aria-modal="true" aria-label={title} onclick={(e) => e.stopPropagation()} onsubmit={submit}>
    <h2>{title}</h2>
    {#if message}<p>{message}</p>{/if}
    {#if input !== undefined}
      <input type="text" bind:this={field} bind:value {placeholder} />
    {/if}
    <div class="actions">
      <button type="button" class="btn ghost" onclick={oncancel}>{cancel}</button>
      <button type="submit" class="btn primary" class:danger-fill={danger} bind:this={confirmBtn}>{confirm}</button>
    </div>
  </form>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 300;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, #000 40%, transparent);
  }
  .dialog {
    width: min(420px, calc(100vw - 32px));
    padding: 22px;
    border-radius: calc(var(--radius) * 1.3);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
  }
  h2 {
    margin: 0 0 8px;
    font-family: var(--font-display);
    font-size: 18px;
    overflow-wrap: anywhere;
  }
  p {
    margin: 0 0 4px;
    color: var(--text-2);
  }
  input {
    width: 100%;
    margin-top: 8px;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 20px;
  }
  .danger-fill {
    background: var(--danger);
    border-color: var(--danger);
    color: #fff;
  }
</style>
