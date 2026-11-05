<script lang="ts">
  let {
    name,
    size = 20,
    stroke = 1.7,
    label = '',
  }: { name: string; size?: number; stroke?: number; label?: string } = $props();
</script>

<svg
  class="icon"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="round"
  stroke-linejoin="round"
  role={label ? 'img' : undefined}
  aria-label={label || undefined}
  aria-hidden={label ? undefined : 'true'}
>
  {#if name === 'eye'}
    <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
    <circle cx="12" cy="12" r="2.6" />
  {:else if name === 'stretch'}
    <circle cx="12" cy="4.2" r="1.8" />
    <path d="M12 6v6.5M12 9l-5.2 3.3M12 9l5.2 3.3M9 21l3-4.5 3 4.5M8.2 12.3 7 17" />
  {:else if name === 'water'}
    <path d="M6.7 3.5h10.6l-1.1 15a2.2 2.2 0 0 1-2.2 2H10a2.2 2.2 0 0 1-2.2-2l-1.1-15Z" />
    <path d="M6.3 11.5c2.2-2 3.7 1.4 5.8-.2 2-1.5 3.4 1.7 5.8-.1" />
  {:else if name === 'posture'}
    <circle cx="12" cy="4.5" r="2" />
    <path d="M9.5 20.5v-4.7L7 11.5M14.5 20.5v-4.7L17 11.5M7 14.2h10M9.5 8.5 12 10l2.5-1.5" />
  {:else if name === 'pause'}
    <path d="M8.6 5.5v13M15.4 5.5v13" />
  {:else if name === 'play'}
    <path d="m8 5 10.5 7L8 19V5Z" />
  {:else if name === 'sun'}
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.2v2.2M12 19.6v2.2M2.2 12h2.2M19.6 12h2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6" />
  {:else if name === 'moon'}
    <path d="M20 15.3A8.2 8.2 0 0 1 8.7 4a8.2 8.2 0 1 0 11.3 11.3Z" />
  {:else if name === 'auto'}
    <path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M18.2 5.8l-1.4 1.4M7.2 16.8l-1.4 1.4" />
    <circle cx="12" cy="12" r="3.2" />
  {:else if name === 'today'}
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M7.5 3v4M16.5 3v4M3.5 9.7h17" />
    <circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none" />
  {:else if name === 'week'}
    <path d="M4 20V10M10 20V4M16 20v-7M22 20v-4" />
  {:else if name === 'settings'}
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1-2.9 2.9-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2H10v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1L4.2 17l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H2.9V10h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8L4.2 7 7.1 4.1l.1.1A1.6 1.6 0 0 0 9 4.5a1.6 1.6 0 0 0 1-1.5v-.2h4v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1L19.8 7l-.1.1a1.6 1.6 0 0 0-.3 1.8 1.6 1.6 0 0 0 1.5 1h.2v4h-.2a1.6 1.6 0 0 0-1.5 1.1Z" />
  {:else if name === 'plus'}
    <path d="M12 5v14M5 12h14" />
  {:else if name === 'minus'}
    <path d="M5 12h14" />
  {:else if name === 'close'}
    <path d="m6 6 12 12M18 6 6 18" />
  {:else if name === 'check'}
    <path d="m4.5 12.5 4.8 4.8L19.5 7" />
  {:else if name === 'skip'}
    <path d="M5 5.5 15 12 5 18.5v-13ZM19 5v14" />
  {:else if name === 'snooze'}
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4.5l3 1.8M9 2h6" />
  {:else if name === 'lock'}
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V7.3a4 4 0 0 1 8 0v3.2M12 14.5v2.5" />
  {:else if name === 'gamepad'}
    <path d="M7.5 8h9a5 5 0 0 1 4.8 6.4l-.8 2.7a2.3 2.3 0 0 1-4 1l-1.1-1.4H8.6l-1.1 1.4a2.3 2.3 0 0 1-4-1l-.8-2.7A5 5 0 0 1 7.5 8Z" />
    <path d="M7.5 11v3M6 12.5h3M16.5 11.8h.01M18.5 13.8h.01" />
  {:else if name === 'monitor'}
    <rect x="2.5" y="4" width="19" height="13" rx="2" />
    <path d="M8 21h8M12 17v4" />
  {:else if name === 'keyboard'}
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <path d="M7 10h.01M10.3 10h.01M13.6 10h.01M16.9 10h.01M7.5 14h9" />
  {:else if name === 'chevron'}
    <path d="m9 5 7 7-7 7" />
  {:else if name === 'spark'}
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />
  {:else if name === 'coffee'}
    <path d="M4 8h12v6.5A4.5 4.5 0 0 1 11.5 19h-3A4.5 4.5 0 0 1 4 14.5V8ZM16 9.5h1.8a2.7 2.7 0 0 1 0 5.4H16M6 3.5v2M10 2.5v3M14 3.5v2" />
  {:else if name === 'window'}
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 8.5h18M6.5 6.3h.01M9.2 6.3h.01" />
  {/if}
</svg>
