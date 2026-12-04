// Records exactly what you hear (knob moves included) and encodes it as MP3 or WAV.
// MP3 is encoded while recording, so long recordings use little memory.
import { Mp3Encoder } from '@breezystack/lamejs';

export type RecFormat = 'mp3' | 'wav';

const TAP_SOURCE = `
class PulsarTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false;
    this.size = 4096;
    this.l = new Float32Array(this.size);
    this.r = new Float32Array(this.size);
    this.n = 0;
    this.port.onmessage = (e) => {
      if (e.data === 'flush') { this.flush(); this.port.postMessage('flushed'); return; }
      this.on = !!e.data;
      if (!this.on) this.n = 0;
    };
  }
  flush() {
    if (this.n > 0) {
      this.port.postMessage([this.l.slice(0, this.n), this.r.slice(0, this.n)]);
      this.n = 0;
    }
  }
  process(inputs) {
    const inp = inputs[0];
    if (this.on && inp && inp.length) {
      const l = inp[0], r = inp[1] || inp[0];
      for (let i = 0; i < l.length; i++) {
        this.l[this.n] = l[i];
        this.r[this.n] = r[i];
        if (++this.n === this.size) {
          this.port.postMessage([this.l.slice(0), this.r.slice(0)]);
          this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('pulsar-tap', PulsarTap);
`;

const loaded = new WeakMap<AudioContext, Promise<void>>();

export async function createTap(ctx: AudioContext): Promise<AudioWorkletNode> {
  let p = loaded.get(ctx);
  if (!p) {
    const url = URL.createObjectURL(new Blob([TAP_SOURCE], { type: 'application/javascript' }));
    p = ctx.audioWorklet.addModule(url);
    loaded.set(ctx, p);
  }
  await p;
  return new AudioWorkletNode(ctx, 'pulsar-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
}

const MAX_WAV_SECONDS = 30 * 60;

export class Recording {
  readonly format: RecFormat;
  readonly sampleRate: number;
  frames = 0;
  private mp3?: Mp3Encoder;
  private chunks: Uint8Array[] = [];
  private pcm: Int16Array[] = [];
  full = false;

  constructor(format: RecFormat, sampleRate: number) {
    this.format = format;
    this.sampleRate = sampleRate;
    if (format === 'mp3') this.mp3 = new Mp3Encoder(2, sampleRate, 192);
  }

  get seconds() {
    return this.frames / this.sampleRate;
  }

  push(l: Float32Array, r: Float32Array) {
    if (this.full) return;
    const n = l.length;
    const li = new Int16Array(n);
    const ri = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      li[i] = Math.max(-32768, Math.min(32767, Math.round(l[i] * 32767)));
      ri[i] = Math.max(-32768, Math.min(32767, Math.round(r[i] * 32767)));
    }
    this.frames += n;
    if (this.mp3) {
      const out = this.mp3.encodeBuffer(li, ri);
      if (out.length) this.chunks.push(new Uint8Array(out));
    } else {
      const inter = new Int16Array(n * 2);
      for (let i = 0; i < n; i++) {
        inter[i * 2] = li[i];
        inter[i * 2 + 1] = ri[i];
      }
      this.pcm.push(inter);
      if (this.seconds >= MAX_WAV_SECONDS) this.full = true;
    }
  }

  finish(): Uint8Array {
    if (this.mp3) {
      const end = this.mp3.flush();
      if (end.length) this.chunks.push(new Uint8Array(end));
      return concat(this.chunks);
    }
    return wavFile(this.pcm, this.sampleRate);
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function wavFile(pcm: Int16Array[], sampleRate: number): Uint8Array {
  const samples = pcm.reduce((s, p) => s + p.length, 0);
  const dataBytes = samples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, dataBytes, true);
  const out = new Int16Array(buf, 44);
  let o = 0;
  for (const p of pcm) {
    out.set(p, o);
    o += p.length;
  }
  return new Uint8Array(buf);
}
