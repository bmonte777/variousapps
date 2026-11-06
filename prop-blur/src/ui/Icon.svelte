<script lang="ts">
  interface Props {
    name: string;
    size?: number;
    stroke?: number;
  }
  let { name, size = 22, stroke = 1.8 }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'prop'}
    <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
    <path d="M10.3 10.5C8.2 8.6 6.7 5.9 7.1 4.1c.3-1.4 1.7-1.8 2.6-.7 1 1.3 1.1 4.1.6 7.1Z" fill="currentColor" stroke="none" />
    <path d="M13.7 10.5c2.1-1.9 3.6-4.6 3.2-6.4-.3-1.4-1.7-1.8-2.6-.7-1 1.3-1.1 4.1-.6 7.1Z" fill="currentColor" stroke="none" />
    <path d="M10.3 13.5c-2.1 1.9-3.6 4.6-3.2 6.4.3 1.4 1.7 1.8 2.6.7 1-1.3 1.1-4.1.6-7.1Z" fill="currentColor" stroke="none" />
    <path d="M13.7 13.5c2.1 1.9 3.6 4.6 3.2 6.4-.3 1.4-1.7 1.8-2.6.7-1-1.3-1.1-4.1-.6-7.1Z" fill="currentColor" stroke="none" />
  {:else if name === 'sun'}
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6" />
  {:else if name === 'moon'}
    <path d="M20.3 15.2A8.5 8.5 0 0 1 8.8 3.7a8.5 8.5 0 1 0 11.5 11.5Z" />
  {:else if name === 'auto'}
    <circle cx="12" cy="12" r="8.2" />
    <path d="M12 3.8a8.2 8.2 0 0 0 0 16.4Z" fill="currentColor" stroke="none" />
  {:else if name === 'settings'}
    <circle cx="12" cy="12" r="3.1" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.6 2.6-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21h-3.6v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-2.6-2.6.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3v-3.6h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 2.6-2.6.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5V3h3.6v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 2.6 2.6-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.2v3.6h-.2a1.7 1.7 0 0 0-1.5 1Z" />
  {:else if name === 'info'}
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 10.7v5.1M12 7.8v.1" />
  {:else if name === 'close'}
    <path d="M6 6l12 12M18 6 6 18" />
  {:else if name === 'back'}
    <path d="M15 5l-7 7 7 7" />
  {:else if name === 'chevron'}
    <path d="M7 9.5l5 5 5-5" />
  {:else if name === 'play'}
    <path d="M8 5.2v13.6L19 12 8 5.2Z" fill="currentColor" stroke="none" />
  {:else if name === 'pause'}
    <path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" stroke="none" />
  {:else if name === 'download'}
    <path d="M12 3v11M7.5 10.5 12 15l4.5-4.5M4.5 18.5h15" />
  {:else if name === 'upload'}
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4.5 19.5h15" />
  {:else if name === 'plus'}
    <path d="M12 5v14M5 12h14" />
  {:else if name === 'trash'}
    <path d="M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5l1 14h9l1-14M10 10v6.5M14 10v6.5" />
  {:else if name === 'external'}
    <path d="M14 4h6v6M20 4l-8.5 8.5M18 14.5V20H4V6h5.5" />
  {:else if name === 'check'}
    <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
  {:else if name === 'warning'}
    <path d="M12 3.6 21 20H3L12 3.6Z" />
    <path d="M12 9v4.6M12 16.7v.1" />
  {:else if name === 'camera'}
    <path d="M3.5 8.5h3l1.4-2.2h8.2l1.4 2.2h3v11h-17z" />
    <circle cx="12" cy="14" r="3.6" />
  {:else if name === 'target'}
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.4" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  {:else if name === 'save'}
    <path d="M5 4h11l3 3v13H5z" />
    <path d="M8.5 4v5h7V4M8.5 20v-6h7v6" />
  {:else}
    <circle cx="12" cy="12" r="8.5" />
  {/if}
</svg>
