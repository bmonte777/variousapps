<script lang="ts">
  import type { VizKind } from '../lib/themes';

  let { analyser, kind, playing, themeKey }: { analyser: AnalyserNode | null; kind: VizKind; playing: boolean; themeKey: string } = $props();

  let canvas: HTMLCanvasElement;
  let wrap: HTMLDivElement;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let colors = { bg: '#000', accent: '#f0f', accent2: '#0ff', accent3: '#ff0', text: '#fff', muted: '#888', line: '#333', vizBg: '#000' };
  const freq = new Uint8Array(1024);
  const wave = new Uint8Array(2048);
  const smooth = new Float32Array(128);
  const peaks = new Float32Array(64);
  let needle = [0, 0];
  let gridPhase = 0;

  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n: string) => cs.getPropertyValue(n).trim() || '#888';
    colors = { bg: v('--bg'), accent: v('--accent'), accent2: v('--accent2'), accent3: v('--accent3'), text: v('--text'), muted: v('--muted'), line: v('--line'), vizBg: v('--viz-bg') };
  }

  $effect(() => {
    void themeKey;
    readColors();
    const id = requestAnimationFrame(readColors); // after the theme's CSS variables are applied
    return () => cancelAnimationFrame(id);
  });

  $effect(() => {
    const ro = new ResizeObserver(() => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = wrap.clientWidth;
      h = wrap.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  });

  $effect(() => {
    let raf = 0;
    const g = canvas.getContext('2d')!;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || !w || !h) return;
      const live = !!analyser && playing;
      if (live) {
        analyser!.getByteFrequencyData(freq);
        analyser!.getByteTimeDomainData(wave);
      } else {
        for (let i = 0; i < freq.length; i++) freq[i] = Math.max(0, freq[i] * 0.9);
        for (let i = 0; i < wave.length; i++) wave[i] = 128 + Math.round(Math.sin(i / 40 + now / 700) * 3);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = now / 1000;
      if (kind === 'sunset') sunset(g, t);
      else if (kind === 'leds') leds(g);
      else if (kind === 'vu') vu(g);
      else if (kind === 'scope') scope(g, t);
      else orb(g, t);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  /** Average of frequency bins between two frequencies (0–1). */
  function band(f0: number, f1: number) {
    const sr = analyser?.context.sampleRate ?? 48000;
    const n = freq.length;
    const a = Math.max(0, Math.floor((f0 / (sr / 2)) * n));
    const b = Math.max(a + 1, Math.min(n, Math.ceil((f1 / (sr / 2)) * n)));
    let s = 0;
    for (let i = a; i < b; i++) s += freq[i];
    return s / (b - a) / 255;
  }

  /** Log-spaced bands from 40 Hz to 16 kHz. */
  function bands(count: number, out: Float32Array, ease = 0.35) {
    for (let i = 0; i < count; i++) {
      const f0 = 40 * Math.pow(400, i / count);
      const f1 = 40 * Math.pow(400, (i + 1) / count);
      const v = band(f0, f1);
      out[i] += (v - out[i]) * (v > out[i] ? 0.6 : ease);
    }
    return out;
  }

  function rms() {
    let s = 0;
    for (let i = 0; i < wave.length; i++) {
      const x = (wave[i] - 128) / 128;
      s += x * x;
    }
    return Math.sqrt(s / wave.length);
  }

  // ------------------------------------------------------------------ Outrun: sun, bars, grid
  function sunset(g: CanvasRenderingContext2D, t: number) {
    const horizon = h * 0.62;
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#0a0220');
    sky.addColorStop(1, '#3a0a52');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, horizon);
    const ground = g.createLinearGradient(0, horizon, 0, h);
    ground.addColorStop(0, '#22063a');
    ground.addColorStop(1, '#07010f');
    g.fillStyle = ground;
    g.fillRect(0, horizon, w, h - horizon);
    // stars
    g.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 40; i++) {
      const x = ((i * 97.13) % 1) * w + ((i * 211) % w);
      const y = ((i * 53) % Math.max(1, horizon * 0.7)) + 4;
      g.fillRect(x % w, y, 1.2, 1.2);
    }
    const bass = band(40, 160);
    const R = Math.min(w * 0.22, h * 0.36) * (1 + bass * 0.08);
    const cx = w / 2;
    const cy = horizon - R * 0.25;
    const sun = g.createLinearGradient(0, cy - R, 0, cy + R);
    sun.addColorStop(0, '#ffe45c');
    sun.addColorStop(0.55, '#ff7a3d');
    sun.addColorStop(1, '#ff2b8f');
    g.save();
    g.shadowColor = 'rgba(255, 60, 160, 0.7)';
    g.shadowBlur = 40;
    g.beginPath();
    g.arc(cx, cy, R, Math.PI, 0);
    g.lineTo(cx + R, horizon);
    g.lineTo(cx - R, horizon);
    g.closePath();
    g.fillStyle = sun;
    g.fill();
    g.restore();
    // stripes cut through the lower half
    g.fillStyle = '#2a0844';
    for (let i = 0; i < 6; i++) {
      const y = cy + R * 0.05 + i * R * 0.14;
      const th = 2 + i * 1.6;
      if (y < horizon) g.fillRect(cx - R, y, R * 2, Math.min(th, horizon - y));
    }
    // mirrored spectrum
    const n = 32;
    bands(n, peaks);
    const bw = (w * 0.9) / (n * 2);
    g.save();
    g.shadowColor = colors.accent2;
    g.shadowBlur = 12;
    for (let i = 0; i < n; i++) {
      const v = peaks[i];
      const bh = v * horizon * 0.55;
      const grad = g.createLinearGradient(0, horizon - bh, 0, horizon);
      grad.addColorStop(0, '#22e4ff');
      grad.addColorStop(1, 'rgba(255,62,165,0.85)');
      g.fillStyle = grad;
      g.fillRect(cx + i * bw + 1, horizon - bh, bw - 2, bh);
      g.fillRect(cx - (i + 1) * bw + 1, horizon - bh, bw - 2, bh);
    }
    g.restore();
    // perspective grid
    gridPhase = (gridPhase + 0.006 + bass * 0.02) % 1;
    g.strokeStyle = 'rgba(255, 62, 190, 0.75)';
    g.lineWidth = 1.2;
    g.shadowColor = '#ff3ea5';
    g.shadowBlur = 8;
    g.beginPath();
    for (let i = -14; i <= 14; i++) {
      g.moveTo(cx + i * (w / 28) * 0.18, horizon);
      g.lineTo(cx + i * (w / 14) * 1.3, h);
    }
    for (let k = 0; k < 9; k++) {
      const z = (k + gridPhase) / 9;
      const y = horizon + (h - horizon) * z * z;
      g.moveTo(0, y);
      g.lineTo(w, y);
    }
    g.stroke();
    g.shadowBlur = 0;
    void t;
  }

  // ------------------------------------------------------------------ Modular: LED columns
  function leds(g: CanvasRenderingContext2D) {
    g.fillStyle = colors.vizBg;
    g.fillRect(0, 0, w, h);
    const n = 24;
    const rows = 14;
    bands(n, peaks, 0.25);
    const pad = 14;
    const cw = (w - pad * 2) / n;
    const rh = (h - pad * 2 - 16) / rows;
    for (let i = 0; i < n; i++) {
      const lit = Math.round(peaks[i] * rows * 1.15);
      for (let r = 0; r < rows; r++) {
        const on = r < lit;
        const frac = r / rows;
        const col = frac > 0.82 ? '#ff3b30' : frac > 0.6 ? colors.accent : '#2fd27c';
        g.globalAlpha = on ? 1 : 0.1;
        g.fillStyle = col;
        const x = pad + i * cw + 2;
        const y = h - pad - 16 - (r + 1) * rh + 2;
        g.fillRect(x, y, cw - 4, rh - 3);
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = '#8a8c90';
    g.font = `10px ${getComputedStyle(document.documentElement).getPropertyValue('--font-mono')}`;
    g.textAlign = 'left';
    g.fillText('40', pad, h - 6);
    g.textAlign = 'center';
    g.fillText('1k', w / 2, h - 6);
    g.textAlign = 'right';
    g.fillText('16k Hz', w - pad, h - 6);
  }

  // ------------------------------------------------------------------ Console: two VU meters
  function vu(g: CanvasRenderingContext2D) {
    g.fillStyle = colors.bg;
    g.fillRect(0, 0, w, h);
    const level = Math.min(1, rms() * 3.2);
    const low = Math.min(1, band(30, 180) * 1.25);
    const targets = [level, low];
    needle = needle.map((v, i) => v + (targets[i] - v) * 0.18);
    const meters = w > 520 ? 2 : 1;
    const mw = (w - 24 - (meters - 1) * 14) / meters;
    const mh = Math.min(h - 50, mw * 0.62);
    for (let m = 0; m < meters; m++) {
      const x = 12 + m * (mw + 14);
      const y = Math.max(10, (h - 40 - mh) / 2);
      g.fillStyle = '#2a1c12';
      roundRect(g, x - 4, y - 4, mw + 8, mh + 8, 12);
      g.fill();
      const face = g.createLinearGradient(0, y, 0, y + mh);
      face.addColorStop(0, '#fbf1d6');
      face.addColorStop(1, '#ecd9a8');
      g.fillStyle = face;
      roundRect(g, x, y, mw, mh, 9);
      g.fill();
      const cx = x + mw / 2;
      const cy = y + mh * 1.02;
      const R = Math.min(mw * 0.46, mh * 0.78);
      const a0 = -Math.PI * 0.78;
      const a1 = -Math.PI * 0.22;
      g.lineWidth = 2;
      g.strokeStyle = '#2e1e12';
      g.beginPath();
      g.arc(cx, cy, R, a0, a0 + (a1 - a0) * 0.72);
      g.stroke();
      g.strokeStyle = '#c4381c';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(cx, cy, R, a0 + (a1 - a0) * 0.72, a1);
      g.stroke();
      g.lineWidth = 1.5;
      g.strokeStyle = '#2e1e12';
      g.fillStyle = '#2e1e12';
      g.font = `600 11px ${getComputedStyle(document.documentElement).getPropertyValue('--font-ui')}`;
      g.textAlign = 'center';
      const labels = ['-20', '-10', '-7', '-5', '-3', '0', '+3'];
      labels.forEach((lb, i) => {
        const a = a0 + ((a1 - a0) * i) / (labels.length - 1);
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        g.lineTo(cx + Math.cos(a) * (R - 9), cy + Math.sin(a) * (R - 9));
        g.stroke();
        g.fillStyle = i >= 5 ? '#c4381c' : '#2e1e12';
        g.fillText(lb, cx + Math.cos(a) * (R + 12), cy + Math.sin(a) * (R + 12) + 4);
      });
      g.fillStyle = '#2e1e12';
      g.font = `italic 600 15px ${getComputedStyle(document.documentElement).getPropertyValue('--font-display')}`;
      g.fillText(m === 0 ? 'VU' : 'LOW END', cx, y + mh * 0.62);
      const a = a0 + (a1 - a0) * needle[m];
      g.strokeStyle = '#1a120b';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * (R + 4), cy + Math.sin(a) * (R + 4));
      g.stroke();
      if (meters === 1) break;
    }
    // amber spectrum strip
    const n = 40;
    bands(n, peaks, 0.3);
    const sy = h - 30;
    const bw = (w - 24) / n;
    for (let i = 0; i < n; i++) {
      const v = peaks[i];
      g.fillStyle = colors.accent3;
      g.globalAlpha = 0.25 + v * 0.75;
      g.fillRect(12 + i * bw + 1, sy + 22 - v * 22, bw - 2, Math.max(2, v * 22));
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ Phosphor: oscilloscope
  function scope(g: CanvasRenderingContext2D, t: number) {
    g.fillStyle = 'rgba(2, 8, 4, 0.35)';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(80, 255, 150, 0.09)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 1; i < 10; i++) {
      g.moveTo((w * i) / 10, 0);
      g.lineTo((w * i) / 10, h);
    }
    for (let i = 1; i < 8; i++) {
      g.moveTo(0, (h * i) / 8);
      g.lineTo(w, (h * i) / 8);
    }
    g.stroke();
    // trigger on a rising zero crossing so the trace stands still
    let start = 0;
    for (let i = 1; i < wave.length / 2; i++) {
      if (wave[i - 1] < 128 && wave[i] >= 128) {
        start = i;
        break;
      }
    }
    const span = 1024;
    g.save();
    g.strokeStyle = '#3dff8c';
    g.shadowColor = '#3dff8c';
    g.shadowBlur = 14;
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < span; i++) {
      const v = (wave[start + i] - 128) / 128;
      const x = (i / (span - 1)) * w;
      const y = h * 0.45 - v * h * 0.38;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.restore();
    const n = 48;
    bands(n, peaks, 0.3);
    g.fillStyle = '#ffb84a';
    for (let i = 0; i < n; i++) {
      const v = peaks[i];
      const x = 10 + (i * (w - 20)) / n;
      g.globalAlpha = 0.3 + v * 0.7;
      g.fillRect(x, h - 8 - v * h * 0.16, 3, 3);
    }
    g.globalAlpha = 1;
    void t;
  }

  // ------------------------------------------------------------------ Aurora: breathing orb
  function orb(g: CanvasRenderingContext2D, t: number) {
    g.clearRect(0, 0, w, h);
    const blobs = [
      [0.25 + Math.sin(t * 0.21) * 0.1, 0.35 + Math.cos(t * 0.17) * 0.12, colors.accent],
      [0.75 + Math.cos(t * 0.19) * 0.1, 0.55 + Math.sin(t * 0.23) * 0.12, colors.accent2],
      [0.5 + Math.sin(t * 0.13) * 0.15, 0.8 + Math.cos(t * 0.11) * 0.08, colors.accent3],
    ] as const;
    for (const [bx, by, c] of blobs) {
      const rg = g.createRadialGradient(bx * w, by * h, 0, bx * w, by * h, Math.max(w, h) * 0.45);
      rg.addColorStop(0, c);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.33;
      g.fillStyle = rg;
      g.fillRect(0, 0, w, h);
    }
    g.globalAlpha = 1;
    const n = 64;
    const sm = smooth.subarray(0, n);
    for (let i = 0; i < n; i++) {
      const f0 = 50 * Math.pow(200, i / n);
      const v = band(f0, f0 * 1.25);
      sm[i] += (v - sm[i]) * 0.2;
    }
    const cx = w / 2;
    const cy = h / 2;
    const base = Math.min(w, h) * 0.24;
    g.save();
    g.shadowColor = colors.accent;
    g.shadowBlur = 40;
    const grad = g.createLinearGradient(cx - base, cy - base, cx + base, cy + base);
    grad.addColorStop(0, colors.accent);
    grad.addColorStop(1, colors.accent2);
    g.fillStyle = grad;
    g.globalAlpha = 0.85;
    g.beginPath();
    const pts = 128;
    for (let k = 0; k <= pts; k++) {
      const a = (k / pts) * Math.PI * 2 - Math.PI / 2;
      // Low notes at the top, high notes at the bottom, mirrored left/right: a continuous outline.
      const pos = Math.abs((k / pts) * 2 - 1) * (n - 1);
      const i0 = Math.floor(pos);
      const i1 = Math.min(n - 1, i0 + 1);
      const v = sm[i0] + (sm[i1] - sm[i0]) * (pos - i0);
      const r = base * (1 + v * 0.55 + Math.sin(a * 3 + t) * 0.03);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
    g.restore();
  }

  function roundRect(g: CanvasRenderingContext2D, x: number, y: number, ww: number, hh: number, r: number) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + ww, y, x + ww, y + hh, r);
    g.arcTo(x + ww, y + hh, x, y + hh, r);
    g.arcTo(x, y + hh, x, y, r);
    g.arcTo(x, y, x + ww, y, r);
    g.closePath();
  }
</script>

<div class="viz" bind:this={wrap}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
</div>

<style>
  .viz {
    position: absolute;
    inset: 0;
  }
  canvas {
    width: 100%;
    height: 100%;
    display: block;
  }
</style>
