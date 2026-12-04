<script lang="ts">
  let { name, size = 22 }: { name: string; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if name === 'play'}
    <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none" />
  {:else if name === 'pause'}
    <rect x="6" y="4.5" width="4.2" height="15" rx="1" fill="currentColor" stroke="none" /><rect x="13.8" y="4.5" width="4.2" height="15" rx="1" fill="currentColor" stroke="none" />
  {:else if name === 'next'}
    <path d="M4 7h4.5c3.5 0 4.8 10 8.5 10H20" /><path d="M4 17h4.5c1.4 0 2.4-1.6 3.3-3.6" /><path d="M14.2 9.6C15 8 15.8 7 17 7h3" /><path d="m17.5 4.5 2.5 2.5-2.5 2.5" /><path d="m17.5 14.5 2.5 2.5-2.5 2.5" />
  {:else if name === 'heart'}
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
  {:else if name === 'heart-fill'}
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" fill="currentColor" />
  {:else if name === 'rec'}
    <circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none" />
  {:else if name === 'stop'}
    <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" stroke="none" />
  {:else if name === 'sun'}
    <circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
  {:else if name === 'moon'}
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  {:else if name === 'settings'}
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
  {:else if name === 'list'}
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
  {:else if name === 'close'}
    <path d="M6 6l12 12M18 6 6 18" />
  {:else if name === 'timer'}
    <circle cx="12" cy="13" r="7.5" /><path d="M12 9v4l2.5 2M9.5 2.5h5" />
  {:else if name === 'share'}
    <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" /><path d="M5 12.5v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  {:else if name === 'folder'}
    <path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
  {:else if name === 'trash'}
    <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7" />
  {:else if name === 'edit'}
    <path d="M4 20h4L19 9l-4-4L4 16z" />
  {:else if name === 'auto'}
    <path d="M4 18V9M9 18V5M14 18v-7M19 18v-4" />
  {:else if name === 'drums'}
    <ellipse cx="12" cy="9" rx="8" ry="3" /><path d="M4 9v6.5c0 1.7 3.6 3 8 3s8-1.3 8-3V9" /><path d="m8 3 3 5M17 3l-3 5" />
  {:else if name === 'bass'}
    <path d="M3 14c2.2 0 2.2-6 4.5-6s2.2 8 4.5 8 2.2-8 4.5-8 2.2 6 4.5 6" />
  {:else if name === 'pads'}
    <path d="M3 16c3-5 5-8 9-8s6 3 9 8" /><path d="M3 12c3-3 5-5 9-5s6 2 9 5" opacity=".55" />
  {:else if name === 'arp'}
    <path d="M4 18h3v-3h3v-3h3V9h3V6h4" />
  {:else if name === 'lead'}
    <path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" />
  {:else if name === 'synthwave'}
    <path d="M3 18h18M5 21h14" /><path d="M6.5 14a5.5 5.5 0 0 1 11 0" /><path d="M7.3 11.5h9.4M8.5 9.3h7" />
  {:else if name === 'ambient'}
    <path d="M4 15c2 0 2.5-2 4-2s2 2 4 2 2.5-2 4-2 2 2 4 2" /><path d="M4 19c2 0 2.5-2 4-2s2 2 4 2 2.5-2 4-2 2 2 4 2" opacity=".55" /><circle cx="15" cy="7" r="3" />
  {:else if name === 'techno'}
    <rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" fill="currentColor" />
  {:else if name === 'chiptune'}
    <path d="M7 9h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.3 1.9L14.5 14h-5l-1.2 1.9A3 3 0 0 1 3 14v-1a4 4 0 0 1 4-4z" /><path d="M7.5 11v3M6 12.5h3" /><circle cx="16" cy="11.6" r=".6" fill="currentColor" /><circle cx="17.6" cy="13.2" r=".6" fill="currentColor" />
  {:else if name === 'logo'}
    <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" /><path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4" /><path d="M3.5 3.5a12 12 0 0 0 0 17M20.5 3.5a12 12 0 0 1 0 17" opacity=".55" />
  {/if}
</svg>
