<script lang="ts">
  // While a walk or ride is recording, a small pill on every other screen: distance and time; tap to
  // go back to the map.
  import { ui as hub } from '../../../lib/ui.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { ui as rc } from '../../recomp/lib/ui.svelte';
  import { clock } from '../lib/geo';
  import { kmText, session } from '../lib/session.svelte';
  import { ui } from '../lib/ui.svelte';

  const onTrack = $derived(hub.route.view === 'recomp' && rc.view === 'track');
  function open() {
    if (hub.route.view !== 'recomp') hub.go('recomp');
    rc.go('track');
    ui.go('record');
  }
</script>

{#if (session.recording || session.phase === 'finished') && !onTrack}
  <button class="tk-pill" class:paused={session.phase !== 'recording'} onclick={open}>
    <span class="rec" aria-hidden="true"></span>
    {#if session.phase === 'finished'}{L('Walk or ride finished — save it')}
    {:else}{session.type === 'ride' ? L('Bike ride') : L('Walk')} · {kmText(session.live.distance)} km · {clock(session.live.active)}{/if}
  </button>
{/if}

<style>

.tk-pill {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(84px + env(safe-area-inset-bottom));
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 999px;
  border: 0;
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 800;
  font-size: 15px;
  box-shadow: var(--shadow);
  cursor: pointer;
  white-space: nowrap;
}
:global(.app:not(.narrow)) .tk-pill {
  bottom: 24px;
}
.tk-pill .rec {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--danger);
  animation: tk-blink 1.4s ease-in-out infinite;
}
.tk-pill.paused .rec {
  animation: none;
  background: var(--warn);
}
@keyframes tk-blink {
  50% {
    opacity: 0.25;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tk-pill .rec {
    animation: none;
  }
}
</style>
