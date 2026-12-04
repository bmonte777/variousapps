<script lang="ts">
  import Icon from './Icon.svelte';

  let {
    label,
    icon,
    on,
    resting,
    hit,
    onclick,
  }: { label: string; icon: string; on: boolean; resting: boolean; hit: number; onclick: () => void } = $props();

  let flash = $state(false);
  let t: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!hit || !on) return;
    flash = true;
    clearTimeout(t);
    t = setTimeout(() => (flash = false), 110);
  });
</script>

<button class="pad" class:on class:resting={on && resting} class:flash aria-pressed={on} {onclick} title={on ? `${label} on — tap to mute` : `${label} muted — tap to bring it back`}>
  <span class="led" aria-hidden="true"></span>
  <Icon name={icon} size={26} />
  <span class="name">{label}</span>
  <span class="state">{!on ? 'Muted' : resting ? 'Waiting' : 'On'}</span>
</button>

<style>
  .pad {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 96px;
    padding: 12px 4px 10px;
    border-radius: var(--pad-radius);
    border: 1.5px solid var(--line);
    background: var(--pad-off);
    color: var(--muted);
    transition:
      background 0.15s,
      color 0.15s,
      box-shadow 0.12s,
      transform 0.08s;
    box-shadow: var(--shadow);
  }
  .pad:active {
    transform: scale(0.97);
  }
  .pad.on {
    background: var(--pad-on);
    color: var(--pad-text);
    border-color: color-mix(in srgb, var(--accent) 55%, var(--line));
  }
  .pad.resting {
    border-style: dashed;
    color: color-mix(in srgb, var(--pad-text) 62%, transparent);
  }
  .pad.flash {
    box-shadow:
      0 0 0 2px var(--accent),
      0 0 22px var(--glow);
  }
  .led {
    position: absolute;
    top: 8px;
    right: 9px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--knob-track);
    transition: background 0.08s;
  }
  .on .led {
    background: color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .flash .led {
    background: var(--accent);
    box-shadow: 0 0 10px var(--accent);
  }
  .name {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    letter-spacing: var(--display-tracking);
    text-transform: var(--display-case);
    font-size: 14px;
    line-height: 1.1;
  }
  .state {
    font-family: var(--font-mono);
    font-size: 11px;
    opacity: 0.75;
  }
  :global([data-theme='phosphor']) .pad.flash {
    box-shadow:
      0 0 0 1px var(--accent),
      0 0 16px var(--glow),
      inset 0 0 14px var(--glow);
  }
</style>
