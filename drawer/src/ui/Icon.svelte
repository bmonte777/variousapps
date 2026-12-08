<script lang="ts">
  // One drawn icon set: 24px grid, 1.8 stroke, round caps. Paths are authored here, not glyphs.
  let { name, size = 20, fill = false }: { name: string; size?: number; fill?: boolean } = $props();

  const P: Record<string, string> = {
    folder: 'M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5z',
    'folder-plus': 'M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5z M12 11v6 M9 14h6',
    file: 'M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M14 3v5h5',
    text: 'M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M14 3v5h5 M8.5 13h7 M8.5 16.5h5',
    image: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M21 16l-5-5L7 20',
    video: 'M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z M16 10.5l5-3v9l-5-3',
    audio: 'M9 18V6l11-2v12 M6.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M17.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    archive: 'M4 5h16v4H4z M5.5 9v9.5A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5V9 M10 13h4',
    'archive-add': 'M4 5h16v4H4z M5.5 9v9.5A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5V9 M12 11.5v5 M9.5 14h5',
    code: 'M8.5 8L4 12l4.5 4 M15.5 8L20 12l-4.5 4 M13.5 6l-3 12',
    box: 'M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10',
    back: 'M15 5l-7 7 7 7',
    up: 'M12 19V5 M6 11l6-6 6 6',
    menu: 'M4 7h16 M4 12h16 M4 17h16',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4.2-4.2',
    grid: 'M4 4h6.5v6.5H4z M13.5 4H20v6.5h-6.5z M4 13.5h6.5V20H4z M13.5 13.5H20V20h-6.5z',
    list: 'M8 6h12 M8 12h12 M8 18h12 M4 6h.01 M4 12h.01 M4 18h.01',
    sort: 'M7 4v16 M3.5 16.5L7 20l3.5-3.5 M17 20V4 M13.5 7.5L17 4l3.5 3.5',
    more: 'M12 5h.01 M12 12h.01 M12 19h.01',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    close: 'M6 6l12 12 M18 6L6 18',
    copy: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z M5 15V5a1 1 0 0 1 1-1h10',
    cut: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M8.3 7.7L20 18 M8.3 16.3L20 6',
    paste: 'M9 4h6v3H9z M15 5.5h1.5A1.5 1.5 0 0 1 18 7v1 M9 5.5H7.5A1.5 1.5 0 0 0 6 7v12a1.5 1.5 0 0 0 1.5 1.5H12 M14 12h6v8h-6z',
    trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5',
    edit: 'M4 20l1-4.5L16.5 4a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z M14 6.5l3.5 3.5',
    share: 'M12 15V4 M8 8l4-4 4 4 M5 13v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5.5 M12 7.5h.01',
    star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
    plus: 'M12 5v14 M5 12h14',
    refresh: 'M20 11a8 8 0 1 0 .6 4 M20 4.5V11h-6.5',
    sliders: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    drive: 'M3 14h18v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M3 14l3-8a1 1 0 0 1 .94-.65h10.12A1 1 0 0 1 18 6l3 8 M7 17h.01 M11 17h.01',
    phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M11 18h2',
    sd: 'M8 3h7l4 4v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M10 7v3 M13 7v3 M16 8v2',
    usb: 'M12 20V6 M9 9l3-3 3 3 M6 14h3v3H6z M15 11h3v3h-3z M12 14l-3 0 M12 12l3 0',
    cloud: 'M7 19a4.5 4.5 0 0 1-.7-8.95A6 6 0 0 1 17.8 9 4.6 4.6 0 0 1 17.5 19z',
    download: 'M12 4v11 M7 11l5 5 5-5 M5 20h14',
    upload: 'M12 16V5 M7 9l5-5 5 5 M5 20h14',
    right: 'M9 6l6 6-6 6',
    down: 'M6 9l6 6 6-6',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    'eye-off': 'M4 4l16 16 M9.9 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.8 M6.3 7.7A15 15 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.7-.8 M10.2 10.2a2.5 2.5 0 0 0 3.6 3.6',
    sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z M12 2.5v2 M12 19.5v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M2.5 12h2 M19.5 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
    moon: 'M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z',
    auto: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 3v18 M12 7.5a4.5 4.5 0 0 1 0 9',
    lock: 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z M8 11V8a4 4 0 0 1 8 0v3',
    'select-all': 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8 12.5l2.7 2.7L16 9.5',
    restore: 'M4 12a8 8 0 1 1 2.4 5.7 M4 19v-6h6',
    external: 'M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    shield: 'M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z M9 12l2.2 2.2L15.5 10',
    bin: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5',
    home: 'M4 11l8-7 8 7 M6 9.5V20h4.5v-5h3v5H18V9.5',
    sync: 'M4 12a8 8 0 0 1 13.5-5.8L20 8.5 M20 4v4.5h-4.5 M20 12a8 8 0 0 1-13.5 5.8L4 15.5 M4 20v-4.5h4.5',
    bookmark: 'M7 4h10a1 1 0 0 1 1 1v15l-6-3.5L6 20V5a1 1 0 0 1 1-1z',
  };
  const d = $derived(P[name] ?? P.file);
  const filled = $derived(fill && (name === 'folder' || name === 'star' || name === 'bookmark'));
</script>

<svg class="ico" width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} fill-opacity={filled ? 0.16 : 0} stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path {d} />
</svg>
