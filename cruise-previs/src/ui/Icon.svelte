<script lang="ts" module>
  // One icon family for the whole app: 24-unit grid, 1.75 stroke, round caps and joins.
  // Solid shapes (play, pause, rec) use the same outline so they sit in the same weight.
  export type IconName =
    | 'cam' | 'chase' | 'map' | 'orbit' | 'look' | 'export' | 'info'
    | 'play' | 'pause' | 'prev' | 'next' | 'down' | 'up' | 'close' | 'rec';
</script>

<script lang="ts">
  let { name, size = 20 }: { name: IconName; size?: number } = $props();
</script>

<svg class="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  {#if name === 'cam'}
    <rect x="3" y="7" width="13" height="10" rx="2" />
    <path d="M16 10.5l5-2.5v8l-5-2.5" />
    <circle cx="9.5" cy="12" r="2.4" />
  {:else if name === 'chase'}
    <circle cx="6" cy="6" r="2.6" /><circle cx="18" cy="6" r="2.6" /><circle cx="6" cy="18" r="2.6" /><circle cx="18" cy="18" r="2.6" />
    <path d="M8 8l2.2 2.2M16 8l-2.2 2.2M8 16l2.2-2.2M16 16l-2.2-2.2" />
    <rect x="10" y="10" width="4" height="4" rx="1" />
  {:else if name === 'map'}
    <path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z" />
    <path d="M9 4v13.5M15 6.5V20" />
  {:else if name === 'orbit'}
    <ellipse cx="12" cy="12" rx="9" ry="4.2" transform="rotate(-20 12 12)" />
    <circle cx="12" cy="12" r="2.2" />
    <circle cx="19.6" cy="8.6" r="1.4" class="solid" />
  {:else if name === 'look'}
    <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
    <circle cx="15" cy="7" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="17" r="2" />
  {:else if name === 'export'}
    <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
    <path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  {:else if name === 'info'}
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5" /><circle cx="12" cy="7.8" r="0.6" class="solid" />
  {:else if name === 'play'}
    <path d="M8 5.5v13l10.5-6.5z" class="solid" />
  {:else if name === 'pause'}
    <rect x="6.5" y="5.5" width="3.5" height="13" rx="1" class="solid" /><rect x="14" y="5.5" width="3.5" height="13" rx="1" class="solid" />
  {:else if name === 'prev'}
    <path d="M6 5.5v13" /><path d="M18 6l-8.5 6 8.5 6z" />
  {:else if name === 'next'}
    <path d="M18 5.5v13" /><path d="M6 6l8.5 6L6 18z" />
  {:else if name === 'down'}
    <path d="M6 9.5l6 6 6-6" />
  {:else if name === 'up'}
    <path d="M6 14.5l6-6 6 6" />
  {:else if name === 'close'}
    <path d="M6 6l12 12M18 6L6 18" />
  {:else if name === 'rec'}
    <circle cx="12" cy="12" r="5" class="solid" />
  {/if}
</svg>

<style>
  .icon { display: block; flex: 0 0 auto; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
  .icon :global(.solid) { fill: currentColor; }
</style>
