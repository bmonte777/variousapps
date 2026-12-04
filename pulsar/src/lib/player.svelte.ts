// The player: owns the audio context, schedules the composer's notes a little ahead of
// time (a worker clock keeps it going when the app is in the background), and drives the
// recorder, the sleep timer and the media notification.
import { Song, type NoteEvent } from './engine/composer';
import { Engine, tempoFactor, type Macros } from './engine/synth';
import { LAYERS, STYLES, type Layer, type StyleId } from './engine/styles';
import { randomSeed } from './engine/rng';
import { createTap, Recording } from './engine/recorder';
import { media, saveAudio, type SavedFile } from './platform';
import { addFavourite, favourites, isFavourite, removeFavourite, saveSettings, settings, type Favourite } from './store.svelte';

const CLOCK_SRC = `let id=null;onmessage=(e)=>{clearInterval(id);if(e.data==='start')id=setInterval(()=>postMessage(0),25)}`;

interface UiMark {
  time: number;
  step: number;
  hits: Layer[];
}

export interface SavedRecording extends SavedFile {
  name: string;
  seconds: number;
}

class Player {
  playing = $state(false);
  starting = $state(false);
  song: Song = $state.raw(new Song(settings.style, settings.seed));
  bar = $state(0);
  step = $state(0);
  section = $state('');
  resting: Layer[] = $state([]);
  hits: Record<Layer, number> = $state({ drums: 0, bass: 0, pads: 0, arp: 0, lead: 0 });
  recSeconds = $state<number | null>(null);
  saving = $state(false);
  lastSaved = $state<SavedRecording | null>(null);
  sleepEndsAt = $state<number | null>(null);
  sleepLeft = $state(0);
  message = $state('');

  private ctx: AudioContext | null = null;
  private engine: Engine | null = null;
  private post: GainNode | null = null;
  analyser: AnalyserNode | null = $state.raw(null);
  private tap: AudioWorkletNode | null = null;
  private rec: Recording | null = null;
  private clock: Worker | null = null;
  private fallbackTimer: ReturnType<typeof setInterval> | null = null;
  private nextTime = 0;
  private stepIndex = 0;
  private bucket: NoteEvent[][] = [];
  private marks: UiMark[] = [];
  private raf = 0;
  private sleepFading = false;
  private messageTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    media.listen((a) => {
      if (a === 'play') void this.play();
      else if (a === 'pause' || a === 'noisy') void this.pause();
      else if (a === 'next') void this.newTrack();
      else if (a === 'stop') void this.pause(true);
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && this.playing) this.loopUi();
      });
    }
    this.updateResting();
  }

  get bpm() {
    return Math.round(this.song.bpm * tempoFactor(settings.macros.tempo));
  }

  get isFav() {
    return isFavourite(this.song.styleId, this.song.seed);
  }

  // ---------------------------------------------------------------- audio graph
  private async ensureContext(): Promise<AudioContext> {
    if (this.ctx) return this.ctx;
    const Ctor: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor({ latencyHint: 'playback' });
    this.ctx = ctx;
    this.post = ctx.createGain();
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    an.smoothingTimeConstant = 0.8;
    this.post.connect(an);
    this.post.connect(ctx.destination);
    this.analyser = an;
    try {
      this.tap = await createTap(ctx);
      this.tap.port.onmessage = (e) => {
        if (Array.isArray(e.data) && this.rec) {
          this.rec.push(e.data[0], e.data[1]);
          if (this.rec.full) void this.stopRecording();
        }
      };
      const sink = ctx.createGain();
      sink.gain.value = 0;
      this.post.connect(this.tap);
      this.tap.connect(sink).connect(ctx.destination);
    } catch {
      this.tap = null; // recording unavailable on this device
    }
    return ctx;
  }

  private buildEngine(ctx: AudioContext) {
    const old = this.engine;
    if (old) {
      const t = ctx.currentTime;
      old.fade.gain.cancelScheduledValues(t);
      old.fade.gain.setValueAtTime(old.fade.gain.value, t);
      old.fade.gain.linearRampToValueAtTime(0, t + 0.25);
      setTimeout(() => old.output.disconnect(), 450);
    }
    const e = new Engine(ctx, this.post!);
    e.setStyle(this.song.style);
    e.setMacros(settings.macros);
    for (const l of LAYERS) e.setLayerOn(l, settings.layers[l], true);
    e.setStepSeconds(this.spb());
    this.engine = e;
  }

  private spb() {
    return 60 / (this.song.bpm * tempoFactor(settings.macros.tempo)) / 4;
  }

  // ---------------------------------------------------------------- transport
  async play() {
    if (this.playing || this.starting) return;
    this.starting = true;
    try {
      const ctx = await this.ensureContext();
      if (ctx.state !== 'running') await ctx.resume();
      if (!this.engine) {
        this.buildEngine(ctx);
        this.nextTime = ctx.currentTime + 0.1;
      }
      const t = ctx.currentTime;
      if (this.nextTime < t) this.nextTime = t + 0.05;
      const f = this.engine!.fade.gain;
      f.cancelScheduledValues(t);
      f.setValueAtTime(0, t);
      f.linearRampToValueAtTime(1, t + 0.12);
      this.post!.gain.cancelScheduledValues(t);
      this.post!.gain.setValueAtTime(1, t);
      this.playing = true;
      this.startClock();
      this.tick();
      this.loopUi();
      void this.notify();
    } catch (err) {
      this.flash(`Audio could not start: ${(err as Error).message}`);
    } finally {
      this.starting = false;
    }
  }

  async pause(stopNotification = false) {
    if (!this.playing) {
      if (stopNotification) void media.stop();
      return;
    }
    this.playing = false;
    this.stopClock();
    cancelAnimationFrame(this.raf);
    if (this.recSeconds !== null) await this.stopRecording();
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const f = this.engine!.fade.gain;
    f.cancelScheduledValues(t);
    f.setValueAtTime(f.value, t);
    f.linearRampToValueAtTime(0, t + 0.15);
    // Remember where we are: anything scheduled past the fade is replayed on resume.
    this.rewindToNow();
    setTimeout(() => {
      if (!this.playing && ctx.state === 'running') void ctx.suspend();
    }, 220);
    if (stopNotification) void media.stop();
    else void this.notify();
  }

  toggle() {
    return this.playing ? this.pause() : this.play();
  }

  /** Move the scheduler back to the step that is sounding now, and drop queued notes. */
  private rewindToNow() {
    if (!this.ctx || !this.engine) return;
    const now = this.ctx.currentTime;
    const spb = this.spb();
    const ahead = Math.max(0, Math.round((this.nextTime - now) / spb));
    this.stepIndex = Math.max(0, this.stepIndex - ahead);
    // The old notes are already in the graph: replace the engine so they fall silent.
    this.buildEngine(this.ctx);
    this.engine.fade.gain.value = 0;
    this.nextTime = now + 0.25;
    this.bucket = [];
    if (this.stepIndex % 16 !== 0) this.loadBar(Math.floor(this.stepIndex / 16));
  }

  /** A brand-new track (optionally in another style), with a quick crossfade. */
  async newTrack(style?: StyleId, seed?: number) {
    if (style) settings.style = style;
    settings.seed = seed ?? randomSeed();
    saveSettings();
    this.song = new Song(settings.style, settings.seed);
    this.stepIndex = 0;
    this.bucket = [];
    this.marks = [];
    this.bar = 0;
    this.step = 0;
    this.updateResting();
    if (this.ctx && this.engine) {
      this.buildEngine(this.ctx);
      this.nextTime = this.ctx.currentTime + 0.12;
      if (this.playing) {
        const t = this.ctx.currentTime;
        this.engine.fade.gain.setValueAtTime(0, t);
        this.engine.fade.gain.linearRampToValueAtTime(1, t + 0.15);
      } else this.engine.fade.gain.value = 0;
    }
    if (this.playing) void this.notify();
    else await this.play();
  }

  setStyle(style: StyleId) {
    if (style === settings.style && this.playing) return;
    void this.newTrack(style);
  }

  playFavourite(f: Favourite) {
    settings.macros = { ...f.macros };
    settings.layers = { ...f.layers };
    settings.auto = f.auto;
    this.engine?.setMacros(settings.macros);
    for (const l of LAYERS) this.engine?.setLayerOn(l, settings.layers[l]);
    void this.newTrack(f.style, f.seed);
  }

  toggleFavourite() {
    const hit = favourites.list.find((f) => f.style === this.song.styleId && f.seed === this.song.seed);
    if (hit) {
      removeFavourite(hit.id);
      this.flash('Removed from favourites');
    } else {
      addFavourite({
        name: this.song.name,
        style: this.song.styleId,
        seed: this.song.seed,
        macros: { ...settings.macros },
        layers: { ...settings.layers },
        auto: settings.auto,
      });
      this.flash(`Saved “${this.song.name}” to favourites`);
    }
  }

  // ---------------------------------------------------------------- knobs and pads
  setMacro(k: keyof Macros, v: number) {
    settings.macros[k] = Math.max(0, Math.min(1, v));
    this.engine?.setMacros({ [k]: settings.macros[k] });
    if (k === 'tempo') this.engine?.setStepSeconds(this.spb());
    saveSettings();
    if (k === 'tempo' && this.playing) void this.notify();
  }

  setLayer(l: Layer, on: boolean) {
    settings.layers[l] = on;
    this.engine?.setLayerOn(l, on);
    saveSettings();
  }

  setAuto(on: boolean) {
    settings.auto = on;
    saveSettings();
    this.updateResting();
  }

  private updateResting() {
    const active = this.song.activeLayers(this.bar, settings.auto);
    const r = LAYERS.filter((l) => !active.includes(l));
    if (r.join() !== this.resting.join()) this.resting = r;
    const sec = this.song.position(this.bar).section.name;
    if (sec !== this.section) this.section = sec;
  }

  // ---------------------------------------------------------------- scheduler
  private startClock() {
    this.stopClock();
    try {
      const url = URL.createObjectURL(new Blob([CLOCK_SRC], { type: 'application/javascript' }));
      this.clock = new Worker(url);
      this.clock.onmessage = () => this.tick();
      this.clock.postMessage('start');
    } catch {
      this.fallbackTimer = setInterval(() => this.tick(), 25);
    }
  }

  private stopClock() {
    if (this.clock) {
      this.clock.postMessage('stop');
      this.clock.terminate();
      this.clock = null;
    }
    if (this.fallbackTimer) clearInterval(this.fallbackTimer);
    this.fallbackTimer = null;
  }

  private loadBar(bar: number) {
    const events = this.song.bar(bar, settings.macros.energy, settings.auto);
    this.bucket = Array.from({ length: 16 }, () => []);
    for (const ev of events) this.bucket[Math.min(15, Math.floor(ev.step))].push(ev);
  }

  private tick() {
    if (!this.playing || !this.ctx || !this.engine) return;
    const now = this.ctx.currentTime;
    const ahead = typeof document !== 'undefined' && document.hidden ? 1.5 : 0.18;
    if (this.nextTime < now - 0.1) this.nextTime = now + 0.03; // we were frozen: skip ahead quietly
    let guard = 0;
    while (this.nextTime < now + ahead && guard++ < 128) {
      const spb = this.spb();
      const s = this.stepIndex % 16;
      if (s === 0 || this.bucket.length === 0) this.loadBar(Math.floor(this.stepIndex / 16));
      const hits: Layer[] = [];
      for (const ev of this.bucket[s]) {
        const muted = !settings.layers[ev.layer];
        this.engine.play(ev, this.nextTime + (ev.step - s) * spb, spb);
        if (!muted && !ev.fx && !hits.includes(ev.layer)) hits.push(ev.layer);
      }
      this.marks.push({ time: this.nextTime, step: this.stepIndex, hits });
      if (this.marks.length > 400) this.marks.splice(0, this.marks.length - 400);
      this.nextTime += spb;
      this.stepIndex++;
    }
    this.checkSleep();
  }

  private loopUi = () => {
    cancelAnimationFrame(this.raf);
    const frame = () => {
      if (!this.playing || !this.ctx) return;
      const now = this.ctx.currentTime - (this.ctx.outputLatency || 0);
      let idx = -1;
      for (let i = this.marks.length - 1; i >= 0; i--) {
        if (this.marks[i].time <= now) {
          idx = i;
          break;
        }
      }
      if (idx >= 0) {
        const m = this.marks[idx];
        const stamp = performance.now();
        for (let i = 0; i <= idx; i++) for (const l of this.marks[i].hits) this.hits[l] = stamp;
        const bar = Math.floor(m.step / 16);
        if (m.step % 16 !== this.step) this.step = m.step % 16;
        if (bar !== this.bar) {
          this.bar = bar;
          this.updateResting();
        }
        this.marks.splice(0, idx + 1, { ...m, hits: [] });
      }
      if (this.recSeconds !== null && this.rec) this.recSeconds = this.rec.seconds;
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  };

  // ---------------------------------------------------------------- recording
  get canRecord() {
    return this.tap !== null || this.ctx === null;
  }

  async startRecording() {
    if (!this.playing) await this.play();
    if (!this.ctx || !this.tap) {
      this.flash('Recording is not available on this device');
      return;
    }
    this.rec = new Recording(settings.format, this.ctx.sampleRate);
    this.tap.port.postMessage(true);
    this.recSeconds = 0;
  }

  async stopRecording() {
    if (!this.rec || !this.tap) return;
    this.tap.port.postMessage('flush');
    await new Promise((r) => setTimeout(r, 120));
    this.tap.port.postMessage(false);
    const rec = this.rec;
    this.rec = null;
    this.recSeconds = null;
    if (rec.seconds < 0.5) return;
    this.saving = true;
    try {
      const bytes = rec.finish();
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`;
      const name = `Pulsar - ${this.song.name} - ${stamp}.${rec.format}`;
      const saved = await saveAudio(name, bytes, rec.format === 'mp3' ? 'audio/mpeg' : 'audio/wav');
      this.lastSaved = { ...saved, name, seconds: rec.seconds };
      this.flash(`Saved to ${saved.where}`, 6000);
    } catch (err) {
      this.flash(`Could not save the recording: ${(err as Error).message}`, 8000);
    } finally {
      this.saving = false;
    }
  }

  toggleRecording() {
    return this.recSeconds === null ? this.startRecording() : this.stopRecording();
  }

  // ---------------------------------------------------------------- sleep timer
  setSleep(minutes: number | null) {
    this.sleepFading = false;
    if (this.post && this.ctx) {
      const t = this.ctx.currentTime;
      this.post.gain.cancelScheduledValues(t);
      this.post.gain.setTargetAtTime(1, t, 0.1);
    }
    if (!minutes) {
      this.sleepEndsAt = null;
      this.sleepLeft = 0;
      return;
    }
    this.sleepEndsAt = Date.now() + minutes * 60_000;
    this.sleepLeft = minutes * 60;
    this.flash(`Sleep timer: music fades out in ${minutes} min`);
  }

  private checkSleep() {
    if (this.sleepEndsAt === null) return;
    const left = Math.max(0, Math.round((this.sleepEndsAt - Date.now()) / 1000));
    if (left !== this.sleepLeft) this.sleepLeft = left;
    if (left <= 25 && !this.sleepFading && this.post && this.ctx) {
      this.sleepFading = true;
      const t = this.ctx.currentTime;
      this.post.gain.cancelScheduledValues(t);
      this.post.gain.setValueAtTime(this.post.gain.value, t);
      this.post.gain.linearRampToValueAtTime(0, t + Math.max(1, left));
    }
    if (left <= 0) {
      this.sleepEndsAt = null;
      this.sleepFading = false;
      void this.pause(true).then(() => {
        if (this.post && this.ctx) this.post.gain.setValueAtTime(1, this.ctx.currentTime);
      });
    }
  }

  // ---------------------------------------------------------------- misc
  private notify() {
    const text = `${STYLES[this.song.styleId].label} · ${this.song.key} · ${this.bpm} BPM`;
    return media.update(this.song.name, text, this.playing);
  }

  flash(msg: string, ms = 3500) {
    this.message = msg;
    clearTimeout(this.messageTimer);
    this.messageTimer = setTimeout(() => (this.message = ''), ms);
  }
}

export const player = new Player();
