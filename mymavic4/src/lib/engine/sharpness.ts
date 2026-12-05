/**
 * Photo sharpness for the post-flight check: variance of the Laplacian on a grey crop from the
 * middle of each photo (at full resolution). Soft photos — motion blur, missed focus — score far
 * below the rest of the same flight, so they are judged against that flight's own median.
 */

/** Grey values (0–255) from RGBA pixels. */
export function toGray(rgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return g;
}

/** Variance of the 4-neighbour Laplacian — higher is sharper. */
export function laplacianVariance(g: ArrayLike<number>, w: number, h: number): number {
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const l = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i];
    sum += l; sum2 += l * l; n++;
  }
  if (!n) return 0;
  const m = sum / n;
  return sum2 / n - m * m;
}

export interface SharpScore { name: string; score: number }

/** Photos scoring under `ratio` × the flight's median (and the flight has enough photos to judge). */
export function softPhotos(scores: SharpScore[], ratio = 0.4): string[] {
  const ok = scores.filter((s) => Number.isFinite(s.score) && s.score > 0);
  if (ok.length < 5) return [];
  const sorted = ok.map((s) => s.score).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return ok.filter((s) => s.score < median * ratio).map((s) => s.name);
}
