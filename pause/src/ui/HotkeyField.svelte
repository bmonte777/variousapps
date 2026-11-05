<script lang="ts">
  import Icon from './Icon.svelte';

  let {
    value,
    apply,
  }: {
    value: string;
    apply: (value: string) => Promise<boolean>;
  } = $props();

  let recording = $state(false);
  let busy = $state(false);
  let error = $state('');

  function begin() {
    error = '';
    recording = true;
  }

  function keyName(event: KeyboardEvent): string | null {
    if (event.key.length === 1) {
      if (event.key === ' ') return 'Space';
      return event.key.toUpperCase();
    }
    if (/^F([1-9]|1[0-9]|2[0-4])$/.test(event.key)) return event.key.toUpperCase();
    if (event.key.startsWith('Arrow')) return event.key;
    if (event.key === 'Escape') return 'Escape';
    if (event.key === 'Spacebar') return 'Space';
    if (['Enter', 'Tab', 'Home', 'End', 'Insert', 'Delete', 'PageUp', 'PageDown'].includes(event.key))
      return event.key;
    return null;
  }

  async function handleKey(event: KeyboardEvent) {
    if (!recording) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      recording = false;
      return;
    }
    const name = keyName(event);
    if (!name) return;
    const mods: string[] = [];
    if (event.ctrlKey) mods.push('Ctrl');
    if (event.altKey) mods.push('Alt');
    if (event.shiftKey) mods.push('Shift');
    if (event.metaKey) mods.push('Super');
    if (mods.length === 0) {
      error = 'Add Ctrl or Alt to make it global.';
      return;
    }
    if (event.key === 'Control' || event.key === 'Alt' || event.key === 'Shift' || event.key === 'Meta') return;
    const shortcut = [...mods, name].join('+');
    recording = false;
    busy = true;
    try {
      const ok = await apply(shortcut);
      if (!ok) error = 'Windows would not accept that shortcut.';
    } catch {
      error = 'That shortcut is already taken.';
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window onkeydown={handleKey} />

<div class="hotkey-field">
  <button
    type="button"
    class="hotkey-button"
    class:recording
    onclick={begin}
    aria-label={recording ? 'Press a new shortcut' : `Global shortcut ${value}. Click to change.`}
    disabled={busy}
  >
    <Icon name="keyboard" size={16} />
    {#if recording}
      <span class="prompt">Press shortcut…</span>
    {:else}
      <span class="keys">
        {#each value.split('+') as key}
          <kbd>{key}</kbd>
        {/each}
      </span>
    {/if}
  </button>
  <p class="hint">
    {#if error}
      <span class="error">{error}</span>
    {:else if recording}
      Use Ctrl or Alt + a letter, number or F-key · Esc to cancel
    {:else}
      Opens the pause chooser from anywhere
    {/if}
  </p>
</div>

<style>
  .hotkey-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
    align-items: flex-end;
  }
  .hotkey-button {
    min-height: 32px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 4px 10px;
    border: var(--border-width) solid var(--line-strong);
    border-radius: var(--button-radius);
    background: var(--surface);
    color: var(--text);
    font-size: 11px;
    white-space: nowrap;
  }
  .hotkey-button:hover {
    border-color: var(--accent);
  }
  .hotkey-button.recording {
    border-color: var(--accent);
    color: var(--accent-text);
    background: var(--accent-soft);
  }
  .hotkey-button:disabled {
    opacity: 0.6;
  }
  .keys {
    display: inline-flex;
    align-items: center;
    gap: 3px;
  }
  kbd {
    display: inline-block;
    min-width: 19px;
    padding: 1px 4px;
    border: 1px solid var(--line);
    border-bottom-color: var(--line-strong);
    border-radius: 3px;
    background: var(--surface-2);
    color: var(--text);
    font-family: var(--font-num);
    font-size: 9px;
    text-align: center;
  }
  .prompt {
    font-family: var(--font-num);
    font-size: 9px;
  }
  .hint {
    color: var(--faint);
    font-size: 8.5px;
    text-align: right;
    max-width: 220px;
    line-height: 1.35;
  }
  .error {
    color: var(--danger);
  }
</style>
