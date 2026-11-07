// One live mirroring session: receives the device's video and audio over the local relay,
// decodes them with the GPU (WebCodecs) and sends touches, keys and clipboard back.
import { api, appendFile, logEvent, writeClipboard, writeFile, type MirrorOptions } from './api';
import {
  ACTION,
  BUTTON,
  CODEC,
  KEY,
  MSG_AUDIO,
  MSG_VIDEO,
  POINTER_MOUSE,
  TYPE,
  avcCodecString,
  backOrScreenOnMsg,
  concat,
  describeAvc,
  displayPowerMsg,
  keycodeMsg,
  parsePacket,
  scanFileMsg,
  scrollMsg,
  setClipboardMsg,
  simpleMsg,
  textMsgs,
  touchMsg,
  type MediaPacket,
  type Position,
} from './protocol';

export type MirrorState = 'starting' | 'live' | 'ended' | 'error';

export interface Shot {
  path: string;
  kind: 'screenshot' | 'recording';
}

export class MirrorSession {
  state = $state<MirrorState>('starting');
  message = $state('Starting the mirroring engine on the device…');
  frame = $state({ width: 0, height: 0 });
  fps = $state(0);
  mbps = $state(0);
  codecLabel = $state('');
  audio = $state<'off' | 'starting' | 'on' | 'unavailable'>('off');
  muted = $state(false);
  volume = $state(1);
  recording = $state(false);
  recordStarted = $state(0);
  screenOff = $state(false);
  deviceName = $state('');
  engine = $state('');
  warning = $state('');

  private ws: WebSocket | null = null;
  private sessionId = '';
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private decoder: VideoDecoder | null = null;
  private codecString = '';
  private pendingConfig: Uint8Array | null = null;
  private needKey = true;
  private frames = 0;
  private bytes = 0;
  private statTimer: ReturnType<typeof setInterval> | null = null;
  private audioPipe: AudioPipe | null = null;
  private recorder: Recorder | null = null;
  private clipSeq = 1n;
  private lastDeviceClip = '';
  private closed = false;
  onFirstFrame: (() => void) | null = null;
  private gotFrame = false;
  // Counters for the log and for explaining a missing picture.
  private videoPackets = 0;
  private keyFrames = 0;
  private decodedFrames = 0;
  private decoderErrors = 0;
  private lastDecoderError = '';
  private accel: HardwareAcceleration = 'no-preference';
  private pictureTimer: ReturnType<typeof setTimeout> | null = null;

  private log(text: string) {
    logEvent('mirror', `${this.serial}: ${text}`);
  }

  constructor(
    public serial: string,
    private options: MirrorOptions,
  ) {}

  attach(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  }

  async start() {
    if (typeof VideoDecoder === 'undefined') {
      this.fail('This version of Windows\' web engine has no video decoder. Update Microsoft Edge WebView2 and try again.');
      return;
    }
    this.closed = false;
    this.state = 'starting';
    this.message = 'Starting the mirroring engine on the device…';
    if (this.options.audio) {
      this.audioPipe = new AudioPipe();
      this.audioPipe.setVolume(this.muted ? 0 : this.volume);
      this.audio = 'starting';
    }
    let info;
    try {
      info = await api.mirrorStart(this.serial, this.options);
    } catch (e) {
      this.log(`start failed: ${e}`);
      this.fail(String(e));
      return;
    }
    this.log(`engine connected (${info.deviceName}); opening the video channel`);
    if (this.closed) {
      api.mirrorStop(info.sessionId);
      return;
    }
    this.sessionId = info.sessionId;
    this.deviceName = info.deviceName;
    this.engine = info.engine;
    this.message = 'Waiting for the first picture…';
    const ws = new WebSocket(info.wsUrl);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onmessage = (ev) => {
      if (typeof ev.data === 'string') this.onText(ev.data);
      else this.onBinary(ev.data as ArrayBuffer);
    };
    ws.onopen = () => this.log('video channel open in the window');
    this.pictureTimer = setTimeout(() => this.noPicture(), 12_000);
    ws.onclose = (ev) => {
      this.log(`video channel closed (code ${ev.code}${this.closed ? ', stopped by you' : ''})`);
      if (!this.closed && this.state !== 'error') {
        if (this.state !== 'ended') this.message = 'Mirroring stopped — the device closed the connection.';
        this.state = 'ended';
      }
      this.cleanup();
    };
    ws.onerror = () => {
      this.log('video channel error in the window');
      if (this.state === 'starting') this.fail('Couldn\'t connect to the local video channel. A security program on this PC may be blocking connections to 127.0.0.1.');
    };
    this.statTimer = setInterval(() => {
      this.fps = this.frames;
      this.mbps = (this.bytes * 8) / 1_000_000;
      this.frames = 0;
      this.bytes = 0;
    }, 1000);
  }

  private fail(msg: string) {
    this.state = 'error';
    this.message = msg;
    this.log(`stopped with error: ${msg}`);
    this.cleanup();
  }

  /** No picture 12 s after connecting: say why, based on what arrived. */
  private noPicture() {
    this.pictureTimer = null;
    if (this.gotFrame || this.closed || this.state !== 'starting') return;
    this.log(
      `no picture after 12 s: ${this.videoPackets} video packets, ${this.keyFrames} key frames, ${this.decodedFrames} decoded, ` +
        `${this.decoderErrors} decoder errors (${this.lastDecoderError || 'none'}), codec ${this.codecString || 'not set'}, mode ${this.accel}`,
    );
    if (!this.videoPackets) {
      this.fail('Connected to the device, but it sent no picture. Unlock the device screen and choose Try again.');
    } else {
      this.fail(
        `The picture arrives from the device, but this PC couldn't decode it${this.lastDecoderError ? ` (${this.lastDecoderError})` : ''}. ` +
          'Update the graphics driver and Microsoft Edge WebView2, or choose the Fast quality in Settings, then Try again.',
      );
    }
  }

  private onText(raw: string) {
    let m: any;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    switch (m.t) {
      case 'ready':
        this.deviceName = m.name;
        break;
      case 'codec':
        if (m.stream === 'video' && m.codec !== CODEC.h264) {
          this.fail('The device sent a video format Tandem doesn\'t decode.');
        }
        if (m.stream === 'audio' && this.audioPipe) this.audioPipe.codec = m.codec;
        break;
      case 'session':
        this.frame = { width: m.width, height: m.height };
        break;
      case 'stream-off':
        if (m.stream === 'audio') {
          this.audio = 'unavailable';
          this.audioPipe?.close();
          this.audioPipe = null;
        }
        break;
      case 'stream-error':
        if (m.stream === 'audio') this.audio = 'unavailable';
        break;
      case 'clipboard':
        if (typeof m.text === 'string' && m.text !== this.lastDeviceClip) {
          this.lastDeviceClip = m.text;
          writeClipboard(m.text);
        }
        break;
      case 'log':
        if (/INJECT_EVENTS|injectInputEvent|SecurityException/i.test(m.text)) {
          this.warning =
            'The device ignores clicks and keys. On Xiaomi, Redmi and POCO devices turn on "USB debugging (Security settings)" in Developer options, then reconnect.';
        }
        break;
      case 'ended':
        this.log(`device ended the session: ${m.reason}`);
        this.state = 'ended';
        this.message = m.reason;
        break;
    }
  }

  private onBinary(buf: ArrayBuffer) {
    this.bytes += buf.byteLength;
    const p = parsePacket(buf);
    if (p.kind === MSG_VIDEO) this.onVideo(p);
    else if (p.kind === MSG_AUDIO) this.audioPipe?.packet(p, () => (this.audio = 'on'));
  }

  private onVideo(p: MediaPacket) {
    this.videoPackets++;
    if (p.key) this.keyFrames++;
    if (p.config) {
      // SPS/PPS: (re)configure the decoder; it's prepended to the next key frame.
      this.pendingConfig = p.data.slice();
      const codec = avcCodecString(this.pendingConfig);
      if (codec && (codec !== this.codecString || !this.decoder || this.decoder.state === 'closed')) {
        this.codecString = codec;
        this.codecLabel = describeAvc(codec);
        this.makeDecoder();
      }
      this.needKey = true;
      return;
    }
    const decoder = this.decoder;
    if (!decoder || decoder.state !== 'configured') return;
    if (this.needKey && !p.key) return;
    // Falling far behind (a slow moment on the PC): skip to the next key frame.
    if (decoder.decodeQueueSize > 24 && !p.key) {
      this.needKey = true;
      this.send(simpleMsg(TYPE.resetVideo));
      return;
    }
    let data = p.data;
    if (this.pendingConfig) {
      data = concat(this.pendingConfig, data);
      this.pendingConfig = null;
    }
    this.needKey = false;
    try {
      decoder.decode(new EncodedVideoChunk({ type: p.key ? 'key' : 'delta', timestamp: p.pts, data }));
    } catch {
      this.needKey = true;
    }
  }

  private makeDecoder() {
    try {
      if (this.decoder && this.decoder.state !== 'closed') this.decoder.close();
    } catch {
      /* already closed */
    }
    const decoder = new VideoDecoder({
      output: (frame) => this.draw(frame),
      error: (e) => {
        this.decoderErrors++;
        this.lastDecoderError = `${e?.name ?? 'Error'}: ${e?.message ?? e}`;
        this.log(`video decoder error #${this.decoderErrors} (${this.accel}): ${this.lastDecoderError}`);
        // The graphics card refused the stream: switch to the processor's decoder.
        if (this.accel !== 'prefer-software') {
          this.accel = 'prefer-software';
          this.log('switching to software video decoding');
        } else if (this.decoderErrors >= 4 && !this.gotFrame) {
          this.fail(`This PC couldn't decode the device's video (${this.lastDecoderError}). Update Microsoft Edge WebView2 and the graphics driver, then Try again.`);
          return;
        }
        // Rebuild on the next config/key frame.
        this.needKey = true;
        this.decoder = null;
        this.codecString = '';
        this.send(simpleMsg(TYPE.resetVideo));
      },
    });
    try {
      decoder.configure({
        codec: this.codecString,
        optimizeForLatency: true,
        hardwareAcceleration: this.accel,
      });
      this.log(`video decoder configured: ${this.codecString} (${this.codecLabel}), ${this.accel}`);
    } catch (e) {
      this.log(`video decoder configure failed: ${e}`);
    }
    this.decoder = decoder;
  }

  private draw(frame: VideoFrame) {
    const c = this.canvas;
    if (c && this.ctx) {
      const w = frame.displayWidth;
      const h = frame.displayHeight;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      this.ctx.drawImage(frame, 0, 0, w, h);
      if (this.frame.width !== w || this.frame.height !== h) this.frame = { width: w, height: h };
    }
    frame.close();
    this.frames++;
    this.decodedFrames++;
    if (!this.gotFrame) {
      this.log(`first picture ${this.frame.width}×${this.frame.height} (${this.accel})`);
      if (this.pictureTimer) clearTimeout(this.pictureTimer);
      this.pictureTimer = null;
      this.gotFrame = true;
      this.state = 'live';
      this.message = '';
      this.onFirstFrame?.();
    }
  }

  // ---------------------------------------------------------------- input

  send(msg: Uint8Array) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(msg);
  }

  get live() {
    return this.state === 'live';
  }

  pointer(action: number, id: bigint, pos: Position, pressure: number, actionButton: number, buttons: number) {
    this.send(touchMsg(action, id, pos, pressure, actionButton, buttons));
  }

  mouse(action: number, pos: Position, buttons: number, actionButton = 0) {
    this.send(touchMsg(action, POINTER_MOUSE, pos, action === ACTION.up ? 0 : 1, actionButton, buttons));
  }

  scroll(pos: Position, h: number, v: number) {
    this.send(scrollMsg(pos, h, v));
  }

  key(keycode: number, meta = 0) {
    this.send(keycodeMsg(ACTION.down, keycode, 0, meta));
    this.send(keycodeMsg(ACTION.up, keycode, 0, meta));
  }

  keyDown(keycode: number, meta = 0, repeat = 0) {
    this.send(keycodeMsg(ACTION.down, keycode, repeat, meta));
  }

  keyUp(keycode: number, meta = 0) {
    this.send(keycodeMsg(ACTION.up, keycode, 0, meta));
  }

  text(t: string) {
    for (const m of textMsgs(t)) this.send(m);
  }

  back() {
    // Also wakes the screen when it's off, like scrcpy's right click.
    this.send(backOrScreenOnMsg(ACTION.down));
    this.send(backOrScreenOnMsg(ACTION.up));
  }

  home() {
    this.key(KEY.home);
  }

  recents() {
    this.key(KEY.appSwitch);
  }

  power() {
    this.key(KEY.power);
  }

  volumeUp() {
    this.key(KEY.volumeUp);
  }

  volumeDown() {
    this.key(KEY.volumeDown);
  }

  rotate() {
    this.send(simpleMsg(TYPE.rotateDevice));
  }

  notifications() {
    this.send(simpleMsg(TYPE.expandNotifications));
  }

  quickSettings() {
    this.send(simpleMsg(TYPE.expandSettings));
  }

  collapsePanels() {
    this.send(simpleMsg(TYPE.collapsePanels));
  }

  setScreenOff(off: boolean) {
    this.send(displayPowerMsg(!off));
    this.screenOff = off;
  }

  /** Put the PC's clipboard on the device and paste it into the focused field. */
  paste(text: string) {
    if (!text) return;
    this.lastDeviceClip = text;
    this.send(setClipboardMsg(this.clipSeq++, text, true));
  }

  scanFiles(paths: string[]) {
    for (const p of paths) this.send(scanFileMsg(p));
  }

  setVolume(v: number) {
    this.volume = v;
    this.audioPipe?.setVolume(this.muted ? 0 : v);
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audioPipe?.setVolume(this.muted ? 0 : this.volume);
  }

  // ---------------------------------------------------------------- capture

  async screenshot(folder: string, label: string): Promise<string | null> {
    const c = this.canvas;
    if (!c || !this.gotFrame) return null;
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (!blob) return null;
    const name = `${safeName(label)} ${stamp()}.png`;
    return writeFile(joinPath(folder, name), new Uint8Array(await blob.arrayBuffer()));
  }

  startRecording(folder: string, label: string) {
    if (!this.canvas || this.recorder) return;
    this.recorder = new Recorder(this.canvas, this.audioPipe?.stream() ?? null, folder, `${safeName(label)} ${stamp()}`);
    this.recording = true;
    this.recordStarted = Date.now();
  }

  async stopRecording(): Promise<string | null> {
    const r = this.recorder;
    this.recorder = null;
    this.recording = false;
    if (!r) return null;
    return r.stop();
  }

  // ---------------------------------------------------------------- end

  async stop() {
    this.closed = true;
    if (this.recorder) await this.stopRecording();
    if (this.screenOff) this.setScreenOff(false);
    this.ws?.close();
    if (this.sessionId) api.mirrorStop(this.sessionId);
    this.cleanup();
  }

  private cleanup() {
    if (this.pictureTimer) clearTimeout(this.pictureTimer);
    this.pictureTimer = null;
    if (this.statTimer) clearInterval(this.statTimer);
    this.statTimer = null;
    try {
      if (this.decoder && this.decoder.state !== 'closed') this.decoder.close();
    } catch {
      /* closed */
    }
    this.decoder = null;
    this.audioPipe?.close();
    this.audioPipe = null;
    if (this.recorder) this.stopRecording();
    this.fps = 0;
    this.mbps = 0;
  }
}

// ------------------------------------------------------------------ audio

class AudioPipe {
  codec = 0;
  private ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
  private gain: GainNode;
  private dest: MediaStreamAudioDestinationNode;
  private decoder: AudioDecoder | null = null;
  private next = 0;
  private onFirst: (() => void) | null = null;

  constructor() {
    this.gain = this.ctx.createGain();
    this.gain.connect(this.ctx.destination);
    this.dest = this.ctx.createMediaStreamDestination();
    this.gain.connect(this.dest);
  }

  stream(): MediaStream {
    return this.dest.stream;
  }

  setVolume(v: number) {
    this.gain.gain.value = v;
  }

  packet(p: MediaPacket, onFirst: () => void) {
    if (p.config) {
      this.configure(p.data.slice());
      this.onFirst = onFirst;
      return;
    }
    if (!this.decoder || this.decoder.state !== 'configured') return;
    try {
      this.decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: p.pts, data: p.data }));
    } catch {
      /* skip a damaged packet */
    }
  }

  private configure(description: Uint8Array) {
    const codec = this.codec === CODEC.aac ? 'mp4a.40.2' : this.codec === CODEC.flac ? 'flac' : 'opus';
    try {
      this.decoder?.close();
    } catch {
      /* closed */
    }
    this.decoder = new AudioDecoder({
      output: (data) => this.play(data),
      error: () => {
        this.decoder = null;
      },
    });
    this.decoder.configure({ codec, sampleRate: 48000, numberOfChannels: 2, description });
  }

  private play(data: AudioData) {
    const frames = data.numberOfFrames;
    const channels = data.numberOfChannels;
    const buffer = this.ctx.createBuffer(channels, frames, data.sampleRate);
    for (let c = 0; c < channels; c++) {
      const tmp = new Float32Array(frames);
      data.copyTo(tmp, { planeIndex: c, format: 'f32-planar' });
      buffer.copyToChannel(tmp, c);
    }
    data.close();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gain);
    const t = this.ctx.currentTime;
    // Keep about 40 ms of sound queued: enough to avoid crackles, little enough to stay in sync.
    if (this.next < t + 0.01 || this.next > t + 0.2) this.next = t + 0.04;
    src.start(this.next);
    this.next += buffer.duration;
    if (this.onFirst) {
      this.onFirst();
      this.onFirst = null;
    }
  }

  close() {
    try {
      if (this.decoder && this.decoder.state !== 'closed') this.decoder.close();
    } catch {
      /* closed */
    }
    this.ctx.close().catch(() => {});
  }
}

// ------------------------------------------------------------------ recording

class Recorder {
  private rec: MediaRecorder;
  private queue: Promise<void> = Promise.resolve();
  private path: string | null = null;
  private done: Promise<string | null>;

  constructor(canvas: HTMLCanvasElement, audio: MediaStream | null, folder: string, base: string) {
    const video = canvas.captureStream(60);
    const tracks = [...video.getVideoTracks(), ...(audio ? audio.getAudioTracks() : [])];
    const stream = new MediaStream(tracks);
    const types = [
      'video/mp4;codecs=avc1.640033,opus',
      'video/mp4;codecs=avc1.640033,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
    const ext = mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
    this.rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 16_000_000, audioBitsPerSecond: 160_000 });
    const target = joinPath(folder, `${base}.${ext}`);
    this.rec.ondataavailable = (e) => {
      if (!e.data.size) return;
      this.queue = this.queue.then(async () => {
        const bytes = new Uint8Array(await e.data.arrayBuffer());
        if (!this.path) this.path = await writeFile(target, bytes);
        else await appendFile(this.path, bytes);
      });
    };
    this.done = new Promise((resolve) => {
      this.rec.onstop = () => {
        this.queue.then(() => resolve(this.path)).catch(() => resolve(this.path));
      };
    });
    this.rec.start(1000);
  }

  stop(): Promise<string | null> {
    if (this.rec.state !== 'inactive') this.rec.stop();
    return this.done;
  }
}

// ------------------------------------------------------------------ helpers

export function joinPath(folder: string, name: string) {
  const sep = folder.includes('\\') ? '\\' : '/';
  return folder.endsWith(sep) ? folder + name : folder + sep + name;
}

function safeName(s: string) {
  return s.replace(/[<>:"/\\|?*]/g, '').trim() || 'Device';
}

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
}

export const MOUSE_BUTTON_TO_ANDROID = [BUTTON.primary, BUTTON.tertiary, BUTTON.secondary, BUTTON.back, BUTTON.forward];
