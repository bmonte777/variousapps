// Stand-in backend for viewing the interface in a normal browser (design screenshots and
// development). Inside the Windows app this file is never used.

type Listener = (payload: unknown) => void;
const listeners = new Map<string, Set<Listener>>();
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();

const DEVICES = [
  { serial: 'f3a91c07', state: 'device', model: '2410CRP4CG', product: 'uke', device: 'uke', usb: true },
  { serial: '8d2e55b1', state: 'device', model: '24117RN76G', product: 'tanzanite', device: 'tanzanite', usb: true },
  ...(params.has('unauthorized') ? [{ serial: 'R5CT90ZZ', state: 'unauthorized', model: '', product: '', device: '', usb: true }] : []),
];

const INFO: Record<string, unknown> = {
  f3a91c07: {
    manufacturer: 'Xiaomi', model: '2410CRP4CG', marketingName: 'Xiaomi Pad 7', android: '15', sdk: 35,
    battery: 81, charging: true, storageTotal: 245_798_732_000, storageFree: 147_033_300_000, screen: '2136x3200', xiaomi: true,
  },
  '8d2e55b1': {
    manufacturer: 'Xiaomi', model: '24117RN76G', marketingName: 'Redmi Note 14', android: '15', sdk: 35,
    battery: 54, charging: false, storageTotal: 245_000_000_000, storageFree: 61_200_000_000, screen: '1080x2400', xiaomi: true,
  },
};

const day = 86400;
const now = Math.floor(Date.now() / 1000);
const d = (name: string, age: number) => ({ name, isDir: true, size: 3452, mtime: now - age * day });
const f = (name: string, size: number, age: number) => ({ name, isDir: false, size, mtime: now - age * day });

const TREE: Record<string, ReturnType<typeof d>[]> = {
  '/sdcard': [
    d('Alarms', 300), d('Android', 2), d('DCIM', 0.1), d('Documents', 4), d('Download', 0.4), d('Movies', 22),
    d('Music', 60), d('Pictures', 1), d('Recordings', 90), d('Eclipse 2026', 80), d('Field notes', 12),
    f('.nomedia', 0, 200), f('backup-notes.txt', 4_210, 15),
  ],
  '/sdcard/DCIM': [d('Camera', 0.1), d('Screenshots', 3), d('.thumbnails', 40)],
  '/sdcard/DCIM/Camera': Array.from({ length: 24 }, (_, i) =>
    f(`IMG_20261104_${String(181502 + i * 37).padStart(6, '0')}.jpg`, 3_400_000 + i * 91_000, 1 + i * 0.04),
  ).concat([f('VID_20261102_203311.mp4', 412_000_000, 3)]),
  '/sdcard/Download': [
    f('Segovia-eclipse-field-guide.pdf', 8_412_993, 30), f('Mitchell-Plateau-map.png', 2_201_450, 12),
    f('Tandem-test.apk', 14_300_000, 0.2), f('boarding-pass.pdf', 312_002, 2), d('Telegram', 6),
  ],
  '/sdcard/Eclipse 2026': [d('Bracket set A', 80), d('Bracket set B', 80), f('exposure-plan.txt', 6_100, 81), f('corona-stack.tif', 251_000_000, 79)],
  '/sdcard/Documents': [f('Roster November.xlsx', 32_000, 5), f('Spanish verbs.pdf', 1_200_000, 9)],
  '/sdcard/Pictures': [d('Screenshots', 1), d('Lightroom', 20), f('wallpaper.jpg', 1_900_000, 40)],
};

const SVG_PHOTO = (hue: number) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue},60%,62%)"/><stop offset="1" stop-color="hsl(${hue + 40},55%,30%)"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><path d="M0 230 L90 160 L160 210 L250 120 L400 230 L400 300 L0 300Z" fill="hsl(${hue + 80},30%,18%)"/><circle cx="300" cy="80" r="26" fill="hsl(45,90%,85%)"/></svg>`,
  );

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function invoke(cmd: string, args: Record<string, any> = {}): Promise<unknown> {
  await delay(60);
  switch (cmd) {
    case 'engine_info':
      return { adbFound: true, serverFound: true, scrcpy: '5.0.1', appVersion: 'demo' };
    case 'devices':
      return params.has('empty') ? [] : DEVICES;
    case 'device_info':
      return INFO[args.serial] ?? INFO.f3a91c07;
    case 'places':
      return [
        { label: 'Internal storage', path: '/sdcard', kind: 'storage' },
        { label: 'Camera', path: '/sdcard/DCIM/Camera', kind: 'folder' },
        { label: 'Pictures', path: '/sdcard/Pictures', kind: 'folder' },
        { label: 'Screenshots', path: '/sdcard/Pictures/Screenshots', kind: 'folder' },
        { label: 'Downloads', path: '/sdcard/Download', kind: 'folder' },
        { label: 'Documents', path: '/sdcard/Documents', kind: 'folder' },
        { label: 'Movies', path: '/sdcard/Movies', kind: 'folder' },
        { label: 'Music', path: '/sdcard/Music', kind: 'folder' },
        { label: 'SD card · 3A41-1F07', path: '/storage/3A41-1F07', kind: 'card' },
      ];
    case 'list_dir': {
      const dir = String(args.path).replace(/\/$/, '') || '/';
      const list = TREE[dir] ?? [];
      return list.map((e) => ({ ...e, path: `${dir}/${e.name}` }));
    }
    case 'preview_file': {
      const n = String(args.path);
      let h = 0;
      for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360;
      return SVG_PHOTO(h);
    }
    case 'default_folders':
      return { pictures: 'C:\\Users\\Bruno\\Pictures\\Tandem', videos: 'C:\\Users\\Bruno\\Videos\\Tandem', downloads: 'C:\\Users\\Bruno\\Downloads\\Tandem' };
    case 'mirror_start': {
      const ws = params.get('demoWs');
      if (!ws) throw 'Demo mode has no device to mirror.';
      return { sessionId: 'demo', wsUrl: ws, deviceName: 'Xiaomi Pad 7', audio: false, engine: 'scrcpy 5.0.1' };
    }
    case 'start_upload':
    case 'start_download': {
      const id = Math.floor(Math.random() * 1e6);
      fakeTransfer(id, cmd === 'start_upload' ? 'upload' : 'download', args);
      return id;
    }
    case 'mirror_log':
      return '';
    case 'foreign_adb':
      return params.has('foreign') ? ['C:\\Program Files (x86)\\Xiaomi\\MiPhoneAssistant\\adb.exe'] : [];
    case 'connection_report':
      return `=== Tandem ===\nDemo report\n\n=== Window (WebView2) ===\n${args.windowInfo}`;
    default:
      return null;
  }
}

function fakeTransfer(id: number, kind: string, args: Record<string, any>) {
  const total = 412_000_000;
  let done = 0;
  const label = kind === 'upload' ? `${(args.locals ?? []).length || 3} items` : String((args.remotes ?? ['file'])[0]).split('/').pop();
  const tick = () => {
    done = Math.min(total, done + total / 30);
    emit('transfer', {
      id, serial: args.serial, kind, label, doneBytes: done, totalBytes: total, filesDone: done >= total ? 3 : 1, filesTotal: 3,
      current: 'VID_20261102_203311.mp4', state: done >= total ? 'done' : 'running', error: null,
      remoteDir: args.remoteDir ?? null, localDir: args.localDir ?? null, media: [], saved: [],
    });
    if (done < total) setTimeout(tick, 200);
  };
  tick();
}

export function emit(event: string, payload: unknown) {
  listeners.get(event)?.forEach((l) => l(payload));
}

export async function listen(event: string, cb: Listener) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event)!.add(cb);
  return () => listeners.get(event)?.delete(cb);
}

export async function writeFile(path: string, _data: Uint8Array) {
  return path;
}
