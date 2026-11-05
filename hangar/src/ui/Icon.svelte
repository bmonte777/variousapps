<script lang="ts" module>
  const P: Record<string, string> = {
    hangar: 'M3 20v-8a9 8 0 0 1 18 0v8M7 20v-7h10v7M2 20h20',
    builds: 'M4 5h16v4H4zM4 15h16v4H4zM8 9v6M16 9v6',
    quota: 'M4 18a8 8 0 1 1 16 0M12 18l4-6M7 18h.01M17 18h.01',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4.9a7.6 7.6 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.4a7.6 7.6 0 0 0-2.2 1.3l-2.4-.9-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-.9a7.6 7.6 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.6 7.6 0 0 0 2.2-1.3l2.4.9 2-3.4-2-1.6c.1-.4.1-.9.1-1.3Z',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z',
    auto: 'M12 21a9 9 0 1 0 0-18v18Z M12 3a9 9 0 0 1 0 18',
    refresh: 'M20 12a8 8 0 0 1-14.3 4.9M4 12A8 8 0 0 1 18.3 7.1M18 3v4.5h-4.5M6 21v-4.5h4.5',
    sync: 'M7 17h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 8ZM12 10v5m0-5-2 2m2-2 2 2',
    offline: 'M2 2l20 20M7 17h10M17.5 9A6 6 0 0 0 9 5.3M6 9a4.5 4.5 0 0 0 1 8',
    pin: 'M9 3h6l-1 6 4 4H6l4-4-1-6ZM12 13v8',
    unpin: 'M9 3h6l-1 6 4 4H6l4-4-1-6ZM12 13v8M3 3l18 18',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    eyeoff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.2 6.2A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2',
    external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    download: 'M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3',
    check: 'M4 12l5 5L20 6',
    close: 'M6 6l12 12M18 6 6 18',
    back: 'M15 18l-6-6 6-6',
    next: 'M9 18l6-6-6-6',
    play: 'M7 4v16l13-8Z',
    rerun: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4',
    lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
    unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.7-1.5',
    warn: 'M12 3 2 20h20L12 3ZM12 10v4M12 17h.01',
    plus: 'M12 5v14M5 12h14',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2ZM10 21h4',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM21 21l-5-5',
    info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 11v6M12 7h.01',
    log: 'M5 3h10l4 4v14H5zM9 10h6M9 14h6M9 18h4',
    key: 'M15 7a4 4 0 1 1-3.5 6L5 19.5V22H2v-3l6.5-6.5A4 4 0 0 1 15 7ZM16 8h.01',
    phone: 'M7 2h10v20H7zM11 18h2',
    windows: 'M3 5l8-1v8H3zM13 4l8-1v9h-8zM3 13h8v7l-8-1zM13 13h8v8l-8-1z',
    open: 'M5 12h14M13 6l6 6-6 6',
    calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  };
</script>

<script lang="ts">
  let { name, size = 22, stroke = 1.9 }: { name: string; size?: number; stroke?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={P[name] || P.info} />
</svg>
