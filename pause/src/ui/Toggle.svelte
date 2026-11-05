<script lang="ts">
  let {
    checked = false,
    label = '',
    onchange,
    disabled = false,
  }: {
    checked?: boolean;
    label?: string;
    onchange?: (value: boolean) => void;
    disabled?: boolean;
  } = $props();
</script>

<button
  type="button"
  class="switch"
  class:on={checked}
  role="switch"
  aria-checked={checked}
  aria-label={label}
  {disabled}
  onclick={() => onchange?.(!checked)}
>
  <span class="thumb"></span>
</button>

<style>
  .switch {
    --switch-w: 42px;
    --switch-h: 24px;
    width: var(--switch-w);
    height: var(--switch-h);
    border-radius: 999px;
    border: 1px solid var(--line-strong);
    background: var(--surface-2);
    padding: 2px;
    display: inline-flex;
    align-items: center;
    flex: 0 0 auto;
    transition:
      background 180ms ease,
      border-color 180ms ease;
  }
  .thumb {
    width: calc(var(--switch-h) - 6px);
    height: calc(var(--switch-h) - 6px);
    border-radius: 50%;
    background: var(--muted);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
    transition:
      transform 180ms ease,
      background 180ms ease;
  }
  .switch.on {
    background: var(--accent);
    border-color: var(--accent);
  }
  .switch.on .thumb {
    background: var(--on-accent);
    transform: translateX(calc(var(--switch-w) - var(--switch-h)));
  }
  .switch:disabled {
    opacity: 0.45;
  }
  .switch:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }
</style>
