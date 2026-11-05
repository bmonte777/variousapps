<script lang="ts">
  let { theme = 'stillwater', size = 32 }: { theme?: string; size?: number } = $props();
</script>

<svg
  class="glyph"
  width={size}
  height={size}
  viewBox="0 0 48 48"
  fill="none"
  aria-hidden="true"
  stroke="currentColor"
  stroke-width="1.4"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  {#if theme === 'sunroom'}
    <path d="M10 41V20a14 14 0 0 1 28 0v21" />
    <path d="M17 41V22a7 7 0 0 1 14 0v19" />
    <circle cx="24" cy="25" r="4" />
    <path d="M24 9v3M11 18l2.4 1.4M37 18l-2.4 1.4M6 41h36" />
  {:else if theme === 'fernway'}
    <path d="M23 43c2-11 1-20 7-29 2-3 5-6 9-8" />
    <path d="M25 35c-5 0-9-3-11-7 5-1 9 1 11 7ZM27 28c-5 1-9-2-11-6 5-2 9 0 11 6ZM30 21c-4 1-7-1-9-5 4-1 7 0 9 5ZM34 14c-3 1-6-1-7-4 4-1 6 0 7 4Z" />
    <circle cx="16" cy="16" r="1.2" fill="currentColor" stroke="none" />
  {:else if theme === 'nocturne'}
    <circle cx="24" cy="24" r="14" />
    <ellipse cx="24" cy="24" rx="20" ry="7" transform="rotate(-28 24 24)" />
    <circle cx="24" cy="24" r="5" />
    <path d="M34 10v4M32 12h4M11 34v3M9.5 35.5h3" />
  {:else if theme === 'sumi'}
    <path
      d="M25 8c9-3 17 5 16 15-1 11-11 19-22 17C9 38 2 27 7 18c3-5 8-8 13-7 7 1 12 6 11 13-1 5-5 9-10 9-6 0-10-5-9-10"
      stroke-width="3.2"
      stroke-opacity=".8"
    />
    <rect x="34" y="32" width="7" height="7" rx=".8" fill="var(--accent)" stroke="none" />
  {:else}
    <circle cx="24" cy="24" r="5" fill="currentColor" stroke="none" fill-opacity=".25" />
    <path d="M10 24a14 14 0 0 1 28 0M15 29a9 9 0 0 1 18 0M20 34a4 4 0 0 1 8 0" opacity=".75" />
    <path d="M24 7v3M24 38v3M7 24h3M38 24h3" opacity=".45" />
  {/if}
</svg>

<style>
  .glyph {
    display: block;
    overflow: visible;
  }
</style>
