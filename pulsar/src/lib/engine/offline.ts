// Renders a stretch of a song faster than real time. Used by the automated checks to make
// sure every style produces clean audio (no silence, no clipping, no NaNs).
import { Song } from './composer';
import { DEFAULT_MACROS, Engine, tempoFactor, type Macros } from './synth';
import type { StyleId } from './styles';

export interface RenderStats {
  seconds: number;
  peak: number;
  rms: number;
  nans: number;
  silentRatio: number;
  ms: number;
}

export async function renderStats(style: StyleId, seed: number, bars: number, macros: Partial<Macros> = {}, startBar = 0, only?: string[]): Promise<RenderStats> {
  const song = new Song(style, seed);
  const m = { ...DEFAULT_MACROS, ...macros };
  const spb = 60 / (song.bpm * tempoFactor(m.tempo)) / 4;
  const seconds = bars * 16 * spb + 2;
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
  const engine = new Engine(ctx);
  engine.setStyle(song.style);
  engine.setMacros(m);
  engine.setStepSeconds(spb);
  // Schedule one bar at a time, just ahead of the render, like the live player does.
  const barSec = 16 * spb;
  const schedule = (b: number) => {
    for (const ev of song.bar(startBar + b, m.energy, true)) if (!only || only.includes(ev.layer)) engine.play(ev, 0.05 + (b * 16 + ev.step) * spb, spb);
  };
  schedule(0);
  for (let b = 1; b < bars; b++) {
    const at = Math.max(0, Math.floor(((0.05 + b * barSec - 0.25) * sr) / 128) * 128) / sr;
    void ctx.suspend(at).then(() => {
      schedule(b);
      void ctx.resume();
    });
  }
  const t0 = performance.now();
  const buf = await ctx.startRendering();
  const ms = performance.now() - t0;
  let peak = 0;
  let sum = 0;
  let nans = 0;
  let silent = 0;
  const win = 2048;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let wsum = 0;
    for (let i = 0; i < d.length; i++) {
      const x = d[i];
      if (!Number.isFinite(x)) {
        nans++;
        continue;
      }
      const a = Math.abs(x);
      if (a > peak) peak = a;
      sum += x * x;
      wsum += x * x;
      if ((i + 1) % win === 0) {
        if (Math.sqrt(wsum / win) < 1e-4) silent++;
        wsum = 0;
      }
    }
  }
  const n = buf.length * 2;
  return { seconds, peak, rms: Math.sqrt(sum / n), nans, silentRatio: silent / ((buf.length / win) * 2), ms };
}
