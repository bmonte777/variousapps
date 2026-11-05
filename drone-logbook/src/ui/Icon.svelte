<script lang="ts" module>
  const P: Record<string, string> = {
    drone: 'M7 7l10 10M17 7 7 17M5 7a2 2 0 1 0 0-.01M19 7a2 2 0 1 0 0-.01M5 17a2 2 0 1 0 0-.01M19 17a2 2 0 1 0 0-.01M10 10h4v4h-4z',
    flights: 'M4 6h16M4 12h16M4 18h10',
    map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14',
    fleet: 'M7 4h10v17H7zM10 2h4M10 9h4M10 13h4',
    stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4.9a7.6 7.6 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.4a7.6 7.6 0 0 0-2.2 1.3l-2.4-.9-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-.9a7.6 7.6 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.6 7.6 0 0 0 2.2-1.3l2.4.9 2-3.4-2-1.6c.1-.4.1-.9.1-1.3Z',
    import: 'M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z',
    auto: 'M12 21a9 9 0 1 0 0-18v18Z M12 3a9 9 0 0 1 0 18',
    back: 'M15 18l-6-6 6-6',
    next: 'M9 18l6-6-6-6',
    play: 'M7 4v16l13-8Z',
    pause: 'M7 4h4v16H7zM14 4h4v16h-4z',
    close: 'M6 6l12 12M18 6 6 18',
    sync: 'M20 12a8 8 0 0 1-14.3 4.9M4 12A8 8 0 0 1 18.3 7.1M18 3v4.5h-4.5M6 21v-4.5h4.5',
    offline: 'M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.4-1.7M2 9.3a15 15 0 0 1 4.2-2.6M22 9.3A15 15 0 0 0 10.5 5M12 20h.01',
    check: 'M4 12l5 5L20 6',
    plus: 'M12 5v14M5 12h14',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z',
    camera: 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
    wind: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8',
    temp: 'M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0Z',
    cloud: 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9Z',
    battery: 'M3 7h16v10H3zM21 10v4M6 10v4M9 10v4',
    pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    download: 'M12 4v11m0 0 4-4m-4 4-4-4M4 20h16',
    file: 'M6 2h8l5 5v15H6zM14 2v5h5',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
    alert: 'M12 3 2 20h20ZM12 10v4M12 17h.01',
    wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.8-.6-.6-2.8Z',
    list: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
    home: 'M3 11 12 3l9 8M5 9v12h14V9',
    image: 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15.5 9a1.5 1.5 0 1 0 0-.01',
    folder: 'M3 6h6l2 2h10v12H3z',
    gauge: 'M12 21a9 9 0 1 1 9-9M12 12l5-3',
    bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
    tag: 'M3 12V3h9l9 9-9 9Z M7.5 7.5h.01',
    layers: 'M12 3 2 8l10 5 10-5zM2 13l10 5 10-5M2 17.5l10 5 10-5',
    route: 'M5 19a2 2 0 1 0 0-.01M19 5a2 2 0 1 0 0-.01M7 19h8a4 4 0 0 0 0-8H9a4 4 0 0 1 0-8h8',
    shield: 'M12 3 4 6v6c0 5 3.4 8.5 8 9 4.6-.5 8-4 8-9V6Z',
    share: 'M4 12v8h16v-8M12 3v13M7 8l5-5 5 5',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
  };
  export const ICONS = Object.keys(P);
</script>

<script lang="ts">
  let { name, size = 22, stroke = 2, fill = false }: { name: string; size?: number; stroke?: number; fill?: boolean } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={P[name] || P.more} />
</svg>
