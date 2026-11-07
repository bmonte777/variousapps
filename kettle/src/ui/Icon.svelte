<script lang="ts">
  // Line icons drawn for Kettle (stroke follows the text colour).
  let { name, size = 22, label = '' }: { name: string; size?: number; label?: string } = $props();
  const P: Record<string, string> = {
    today: 'M4 7h16v13H4zM4 11h16M8 3v4M16 3v4M9 15h2',
    plan: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3M13 14h3M8 17h3',
    train: 'M9 6a3 3 0 0 1 6 0M7.5 9h9l1.5 3.5a6 6 0 1 1-12 0z',
    library: 'M5 4h5v16H5zM10 4h4v16h-4zM15.5 5l3.5-.8 2.2 15.6-3.5.8z',
    progress: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    body: 'M5 4h14l1 16H4zM12 9a3 3 0 0 0-3 3M12 9l2 3',
    equipment: 'M3 12h2M19 12h2M5 8v8M19 8v8M7 6v12M17 6v12M7 12h10',
    settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    back: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7',
    play: 'M7 4l13 8-13 8z',
    pause: 'M7 4h3v16H7zM14 4h3v16h-3z',
    skip: 'M5 4l10 8-10 8zM18 4v16',
    prev: 'M19 4L9 12l10 8zM6 4v16',
    swap: 'M7 7h12l-3-3M17 17H5l3 3',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12l5 5L20 7',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
    auto: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
    walk: 'M13 4.5a1.5 1.5 0 1 0 0 .01M10 21l2-6 3 3v3M9 11l3-3 3 3 3 1M12 8l-1 6',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    timer: 'M12 8v5l3 2M9 2h6M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
    flame: 'M12 3s5 4 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 1-5.5 1-7.5z',
    sync: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
    download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
    shift: 'M12 3a9 9 0 1 0 9 9M12 7v5h5',
    home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
    tree: 'M12 3l6 9h-4l4 6H6l4-6H6zM12 18v3',
    volume: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    up: 'M12 19V5M6 11l6-6 6 6',
    down: 'M12 5v14M6 13l6 6 6-6',
    rope: 'M6 4v6M18 4v6M6 10c0 12 12 12 12 0',
  };
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>
  <path d={P[name] || P.more} />
</svg>
