<script lang="ts" module>
  // 24×24 stroke icons drawn for Tandem.
  export const ICONS: Record<string, string> = {
    home: 'M4 11 12 4l8 7M6 9.5V20h4.5v-5h3v5H18V9.5',
    back: 'M15 5 8 12l7 7',
    recents: 'M6 6h12v12H6z',
    power: 'M12 3v8M7.2 6.4a7 7 0 1 0 9.6 0',
    volUp: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
    volDown: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 10a2.6 2.6 0 0 1 0 4',
    rotate: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
    sliders: 'M5 7h9M18 7h1M5 17h3M12 17h7M14 4.5v5M8 14.5v5',
    camera: 'M4 8h3l1.6-2.5h6.8L17 8h3v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4',
    record: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z',
    stop: 'M7 7h10v10H7z',
    fullscreen: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    exitFullscreen: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
    pin: 'M9 4h6l-1 5 3 3H7l3-3zM12 12v8',
    screenOff: 'M7 3.5h10a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM3 3l18 18',
    screenOn: 'M7 3.5h10a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM11 18h2',
    keyboard: 'M3 7h18v11H3zM6.5 10.5h1M10.5 10.5h1M14.5 10.5h1M8 14.5h8',
    folder: 'M3.5 6.5a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z',
    file: 'M6.5 3.5H14l4 4v13H6.5zM14 3.5V8h4',
    image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.5h.01',
    video: 'M3.5 6.5h12v11h-12zM15.5 10.5l5-3v9l-5-3',
    music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    doc: 'M6.5 3.5H14l4 4v13H6.5zM14 3.5V8h4M9 12.5h6M9 16h6',
    archive: 'M4 5h16v4H4zM5.5 9v10h13V9M10 12.5h4',
    apk: 'M7 9.5h10v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1zM7 9.5a5 5 0 0 1 10 0M9 5l-1-1.5M15 5l1-1.5M10 7.2h.01M14 7.2h.01',
    upload: 'M12 16V4M7 9l5-5 5 5M4 15v4h16v-4',
    download: 'M12 4v12M7 11l5 5 5-5M4 15v4h16v-4',
    newFolder: 'M3.5 6.5a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM12 10.5v5M9.5 13h5',
    refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4',
    up: 'M12 19V5M6 11l6-6 6 6',
    chevronRight: 'M9 5l7 7-7 7',
    chevronDown: 'M5 9l7 7 7-7',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
    trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
    pencil: 'M15 5l4 4L8.5 19.5H4.5v-4zM13 7l4 4',
    copy: 'M8.5 8.5h11v11h-11zM15.5 8.5V4.5h-11v11h4',
    cut: 'M7 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM7 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 7.5l11 9M9 16.5l11-9',
    paste: 'M9 4.5h6v3H9zM8 6H5.5v14.5h13V6H16',
    x: 'M6 6l12 12M18 6 6 18',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.8a7 7 0 0 1-2.1 1.2l-.3 2h-4l-.3-2a7 7 0 0 1-2.1-1.2l-1.9.8-2-3.4 1.6-1.2a7 7 0 0 1 0-3l-1.6-1.2 2-3.4 1.9.8a7 7 0 0 1 2.1-1.2l.3-2h4l.3 2a7 7 0 0 1 2.1 1.2l1.9-.8 2 3.4-1.6 1.2a7 7 0 0 1 0 3z',
    sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
    moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
    auto: 'M12 20.5a8.5 8.5 0 1 0 0-17v17zM12 3.5a8.5 8.5 0 1 0 0 17',
    phone: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18.5h2',
    tablet: 'M5 3.5h14a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5zM11 17.5h2',
    usb: 'M12 3v14M12 3l-2 2.5h4zM12 13l-4-2.5V8M12 15.5l4-2.5v-2.5M8 6.5h0M10.5 20a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z',
    battery: 'M3.5 8h15v8h-15zM18.5 10.5h2v3h-2',
    bolt: 'M13 3 6 13h5l-1 8 7-10h-5z',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    alert: 'M12 4 2.5 20h19zM12 10v4.5M12 17.5h.01',
    open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    eye: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    sd: 'M7 3.5h8l3.5 3.5v13.5H7zM10 7v2.5M12.5 7v2.5M15 7v2.5',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.5h.01',
    speaker: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 9a4 4 0 0 1 0 6',
    speakerOff: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 9.5l5 5M21 9.5l-5 5',
    mirror: 'M3.5 4.5h17v11h-17zM9 19.5h6M12 15.5v4',
    split: 'M3.5 4.5h17v15h-17zM12 4.5v15',
    play: 'M8 5v14l11-7z',
    sort: 'M7 4v16M4 17l3 3 3-3M13 6h7M13 11h5M13 16h3',
    drag: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
    plug: 'M9 3v5M15 3v5M6.5 8h11v3a5.5 5.5 0 0 1-11 0zM12 16.5V21',
  };
</script>

<script lang="ts">
  let { name, size = 18, stroke = 1.7, title = '' }: { name: string; size?: number; stroke?: number; title?: string } = $props();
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
  aria-hidden={title ? undefined : 'true'}
  role={title ? 'img' : undefined}
>
  {#if title}<title>{title}</title>{/if}
  <path d={ICONS[name] ?? ICONS.file} fill={name === 'record' || name === 'play' || name === 'bolt' ? 'currentColor' : 'none'} />
</svg>

<style>
  .icon {
    flex: none;
    display: block;
  }
</style>
