// scrcpy 5.x wire format, as used between Tandem's window and the server running on the device.
// Everything here is pure (no DOM), so it's unit-tested in protocol.test.ts.

export const CODEC = {
  h264: 0x68323634,
  h265: 0x68323635,
  av1: 0x00617631,
  opus: 0x6f707573,
  aac: 0x00616163,
  flac: 0x666c6163,
  raw: 0x00726177,
} as const;

export const MSG_VIDEO = 1;
export const MSG_AUDIO = 2;

const FLAG_CONFIG = 1n << 62n;
const FLAG_KEY = 1n << 61n;
const PTS_MASK = (1n << 61n) - 1n;

export interface MediaPacket {
  kind: number;
  config: boolean;
  key: boolean;
  /** Presentation time in microseconds. */
  pts: number;
  data: Uint8Array;
}

/** Parse one binary message from the relay: [kind u8][pts+flags u64 BE][payload]. */
export function parsePacket(buf: ArrayBuffer): MediaPacket {
  const view = new DataView(buf);
  const kind = view.getUint8(0);
  const raw = view.getBigUint64(1, false);
  return {
    kind,
    config: (raw & FLAG_CONFIG) !== 0n,
    key: (raw & FLAG_KEY) !== 0n,
    pts: Number(raw & PTS_MASK),
    data: new Uint8Array(buf, 9),
  };
}

/** Find H.264 NAL units in an Annex B buffer. */
export function nalUnits(data: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = [];
  let start = -1;
  let i = 0;
  while (i + 2 < data.length) {
    if (data[i] === 0 && data[i + 1] === 0 && (data[i + 2] === 1 || (data[i + 2] === 0 && data[i + 3] === 1))) {
      const len = data[i + 2] === 1 ? 3 : 4;
      if (start >= 0) out.push(data.subarray(start, i));
      start = i + len;
      i += len;
    } else {
      i++;
    }
  }
  if (start >= 0 && start < data.length) out.push(data.subarray(start));
  return out;
}

const hex2 = (n: number) => n.toString(16).padStart(2, '0');

/** WebCodecs codec string for an H.264 stream, from its SPS ("avc1.640028"). */
export function avcCodecString(config: Uint8Array): string | null {
  for (const nal of nalUnits(config)) {
    if ((nal[0] & 0x1f) === 7 && nal.length >= 4) {
      return `avc1.${hex2(nal[1])}${hex2(nal[2])}${hex2(nal[3])}`;
    }
  }
  return null;
}

/** Profile / level / resolution text for the status strip. */
export function describeAvc(codec: string): string {
  const profile = parseInt(codec.slice(5, 7), 16);
  const level = parseInt(codec.slice(9, 11), 16);
  const names: Record<number, string> = { 66: 'Baseline', 77: 'Main', 100: 'High', 110: 'High 10', 122: 'High 4:2:2' };
  return `H.264 ${names[profile] ?? 'profile ' + profile} ${(level / 10).toFixed(1)}`;
}

export function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

// ------------------------------------------------------------------ control messages

export const TYPE = {
  injectKeycode: 0,
  injectText: 1,
  injectTouch: 2,
  injectScroll: 3,
  backOrScreenOn: 4,
  expandNotifications: 5,
  expandSettings: 6,
  collapsePanels: 7,
  getClipboard: 8,
  setClipboard: 9,
  setDisplayPower: 10,
  rotateDevice: 11,
  openHardKeyboardSettings: 15,
  startApp: 16,
  resetVideo: 17,
  scanFile: 22,
} as const;

export const ACTION = { down: 0, up: 1, move: 2, hoverMove: 7 } as const;
export const BUTTON = { primary: 1, secondary: 2, tertiary: 4, back: 8, forward: 16 } as const;
export const POINTER_MOUSE = -1n;
export const POINTER_FINGER = -2n;

const enc = new TextEncoder();

export interface Position {
  x: number;
  y: number;
  width: number;
  height: number;
}

function writePosition(v: DataView, at: number, p: Position) {
  v.setInt32(at, Math.round(p.x));
  v.setInt32(at + 4, Math.round(p.y));
  v.setUint16(at + 8, p.width);
  v.setUint16(at + 10, p.height);
}

export function u16fp(f: number): number {
  const c = Math.min(1, Math.max(0, f));
  const u = Math.floor(c * 65536);
  return u >= 0xffff ? 0xffff : u;
}

export function i16fp(f: number): number {
  const c = Math.min(1, Math.max(-1, f));
  let i = Math.trunc(c * 32768);
  if (i >= 0x7fff) i = 0x7fff;
  return i;
}

export function keycodeMsg(action: number, keycode: number, repeat = 0, metaState = 0): Uint8Array {
  const b = new Uint8Array(14);
  const v = new DataView(b.buffer);
  v.setUint8(0, TYPE.injectKeycode);
  v.setUint8(1, action);
  v.setInt32(2, keycode);
  v.setInt32(6, repeat);
  v.setInt32(10, metaState);
  return b;
}

/** Text is limited to 300 bytes per message on the device; longer text is split. */
export function textMsgs(text: string): Uint8Array[] {
  const out: Uint8Array[] = [];
  let chunk = '';
  const flush = () => {
    if (!chunk) return;
    const bytes = enc.encode(chunk);
    const b = new Uint8Array(5 + bytes.length);
    const v = new DataView(b.buffer);
    v.setUint8(0, TYPE.injectText);
    v.setUint32(1, bytes.length);
    b.set(bytes, 5);
    out.push(b);
    chunk = '';
  };
  for (const ch of text) {
    if (enc.encode(chunk + ch).length > 300) flush();
    chunk += ch;
  }
  flush();
  return out;
}

export function touchMsg(
  action: number,
  pointerId: bigint,
  pos: Position,
  pressure: number,
  actionButton: number,
  buttons: number,
): Uint8Array {
  const b = new Uint8Array(32);
  const v = new DataView(b.buffer);
  v.setUint8(0, TYPE.injectTouch);
  v.setUint8(1, action);
  v.setBigUint64(2, BigInt.asUintN(64, pointerId));
  writePosition(v, 10, pos);
  v.setUint16(22, u16fp(pressure));
  v.setUint32(24, actionButton);
  v.setUint32(28, buttons);
  return b;
}

/** hscroll / vscroll in "wheel clicks", -16..16. */
export function scrollMsg(pos: Position, hscroll: number, vscroll: number, buttons = 0): Uint8Array {
  const b = new Uint8Array(21);
  const v = new DataView(b.buffer);
  v.setUint8(0, TYPE.injectScroll);
  writePosition(v, 1, pos);
  v.setInt16(13, i16fp(hscroll / 16));
  v.setInt16(15, i16fp(vscroll / 16));
  v.setUint32(17, buttons);
  return b;
}

export function backOrScreenOnMsg(action: number): Uint8Array {
  return new Uint8Array([TYPE.backOrScreenOn, action]);
}

export function simpleMsg(type: number): Uint8Array {
  return new Uint8Array([type]);
}

export function getClipboardMsg(copyKey: 0 | 1 | 2): Uint8Array {
  return new Uint8Array([TYPE.getClipboard, copyKey]);
}

export function setClipboardMsg(sequence: bigint, text: string, paste: boolean): Uint8Array {
  const bytes = enc.encode(text).subarray(0, (1 << 18) - 14);
  const b = new Uint8Array(14 + bytes.length);
  const v = new DataView(b.buffer);
  v.setUint8(0, TYPE.setClipboard);
  v.setBigUint64(1, sequence);
  v.setUint8(9, paste ? 1 : 0);
  v.setUint32(10, bytes.length);
  b.set(bytes, 14);
  return b;
}

export function displayPowerMsg(on: boolean): Uint8Array {
  return new Uint8Array([TYPE.setDisplayPower, on ? 1 : 0]);
}

export function scanFileMsg(path: string): Uint8Array {
  const bytes = enc.encode(path);
  const b = new Uint8Array(5 + bytes.length);
  new DataView(b.buffer).setUint32(1, bytes.length);
  b[0] = TYPE.scanFile;
  b.set(bytes, 5);
  return b;
}

export function startAppMsg(name: string): Uint8Array {
  const bytes = enc.encode(name).subarray(0, 255);
  const b = new Uint8Array(2 + bytes.length);
  b[0] = TYPE.startApp;
  b[1] = bytes.length;
  b.set(bytes, 2);
  return b;
}

// ------------------------------------------------------------------ keyboard

export const KEY = {
  home: 3,
  back: 4,
  call: 5,
  volumeUp: 24,
  volumeDown: 25,
  power: 26,
  camera: 27,
  menu: 82,
  appSwitch: 187,
  mute: 164,
  mediaPlayPause: 85,
  mediaNext: 87,
  mediaPrevious: 88,
  brightnessDown: 220,
  brightnessUp: 221,
  sleep: 223,
  wakeup: 224,
} as const;

export const META = {
  shift: 0x01 | 0x40,
  alt: 0x02 | 0x10,
  ctrl: 0x1000 | 0x2000,
  meta: 0x10000 | 0x20000,
  capsLock: 0x100000,
} as const;

/** Keys that are sent as Android key codes (everything else printable is sent as text). */
const SPECIAL: Record<string, number> = {
  Enter: 66,
  NumpadEnter: 160,
  Backspace: 67,
  Delete: 112,
  Tab: 61,
  Escape: 111,
  ArrowUp: 19,
  ArrowDown: 20,
  ArrowLeft: 21,
  ArrowRight: 22,
  Home: 122,
  End: 123,
  PageUp: 92,
  PageDown: 93,
  Insert: 124,
  F1: 131,
  F2: 132,
  F3: 133,
  F4: 134,
  F5: 135,
  F6: 136,
  F7: 137,
  F8: 138,
  F9: 139,
  F10: 140,
  F11: 141,
  F12: 142,
  AudioVolumeUp: 24,
  AudioVolumeDown: 25,
  AudioVolumeMute: 164,
  MediaPlayPause: 85,
  MediaTrackNext: 87,
  MediaTrackPrevious: 88,
};

/** Android key code for a physical key (KeyboardEvent.code), used with Ctrl/Alt combinations. */
export function codeToKeycode(code: string): number | null {
  if (/^Key[A-Z]$/.test(code)) return 29 + (code.charCodeAt(3) - 65);
  if (/^Digit[0-9]$/.test(code)) return 7 + (code.charCodeAt(5) - 48);
  const map: Record<string, number> = {
    Space: 62,
    Minus: 69,
    Equal: 70,
    BracketLeft: 71,
    BracketRight: 72,
    Backslash: 73,
    Semicolon: 74,
    Quote: 75,
    Slash: 76,
    Comma: 55,
    Period: 56,
    Backquote: 68,
  };
  return map[code] ?? SPECIAL[code] ?? null;
}

export interface KeyLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export function metaState(e: KeyLike): number {
  let m = 0;
  if (e.shiftKey) m |= META.shift;
  if (e.altKey) m |= META.alt;
  if (e.ctrlKey) m |= META.ctrl;
  if (e.metaKey) m |= META.meta;
  return m;
}

/**
 * Decide how a key press reaches the device:
 * - `keycode`: special keys and Ctrl/Alt combinations
 * - `text`: left to the text field, so the PC keyboard layout (Portuguese, accents, dead keys)
 *   produces exactly the characters typed
 */
export function classifyKey(e: KeyLike): { kind: 'keycode'; keycode: number; meta: number } | { kind: 'text' } | { kind: 'ignore' } {
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'NumLock', 'ScrollLock', 'Dead', 'Process'].includes(e.key)) {
    return { kind: 'ignore' };
  }
  // AltGr on European keyboards reports Ctrl+Alt: those produce characters (€, @, [ …).
  const altGr = e.ctrlKey && e.altKey && e.key.length === 1;
  const special = SPECIAL[e.key] ?? SPECIAL[e.code];
  if (special !== undefined) {
    return { kind: 'keycode', keycode: special, meta: metaState(e) };
  }
  if ((e.ctrlKey || e.metaKey) && !altGr) {
    const kc = codeToKeycode(e.code);
    return kc === null ? { kind: 'ignore' } : { kind: 'keycode', keycode: kc, meta: metaState(e) };
  }
  return { kind: 'text' };
}

// ------------------------------------------------------------------ geometry

/** Map a point on the displayed picture (CSS pixels) to device-frame pixels. */
export function mapPoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  frame: { width: number; height: number },
): Position {
  const x = ((clientX - rect.left) / rect.width) * frame.width;
  const y = ((clientY - rect.top) / rect.height) * frame.height;
  return {
    x: Math.min(frame.width - 1, Math.max(0, x)),
    y: Math.min(frame.height - 1, Math.max(0, y)),
    width: frame.width,
    height: frame.height,
  };
}

/** Largest size with the frame's aspect ratio that fits in the box. */
export function fitSize(box: { width: number; height: number }, frame: { width: number; height: number }) {
  if (!frame.width || !frame.height || !box.width || !box.height) return { width: 0, height: 0 };
  const s = Math.min(box.width / frame.width, box.height / frame.height);
  return { width: Math.floor(frame.width * s), height: Math.floor(frame.height * s) };
}
