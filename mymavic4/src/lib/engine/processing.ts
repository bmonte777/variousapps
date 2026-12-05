/**
 * Processing settings written into every mission pack:
 *  - WebODM task presets (fast / balanced / high), sized for a PC with 16 GB of RAM;
 *  - Postshot and RealityScan settings for Gaussian splats on an RTX 4070 Ti Super (16 GB VRAM).
 * The JSON follows WebODM's option format ([{ name, value }]) so it can be pasted into a preset or
 * sent through its API; the text file lists the same choices for clicking through the task form.
 */
import { CAMERA_MODES, type CameraMode } from './camera';
import type { Plan } from './types';

export type JobType = 'map' | 'subject' | 'pano';

export interface OdmOption { name: string; value: string | number | boolean }
export interface OdmPreset { name: string; resize: number; options: OdmOption[]; note: string }

export function jobType(plan: Plan): JobType {
  if (plan.missions.some((m) => m.id.startsWith('P'))) return 'pano';
  if (plan.missions.some((m) => /^(A|K)/.test(m.id))) return 'map';
  return 'subject';
}

function photoCount(plan: Plan) {
  return plan.missions.filter((m) => m.kind === 'photo' && m.id !== 'T0').reduce((a, m) => a + m.wps.reduce((b, w) => b + (w.act === 'photo' ? w.shots?.length ?? 1 : 0), 0), 0);
}

/** Presets tuned by job type and dataset size for 16 GB of RAM. */
export function webodmPresets(plan: Plan): OdmPreset[] {
  const n = photoCount(plan);
  const mode: CameraMode = (plan.missions.find((m) => m.kind === 'photo' && m.id !== 'T0')?.cameraMode) ?? plan.options.cameraMode;
  const big = CAMERA_MODES[mode].mp >= 48;
  const fly = plan.missions.some((m) => m.capture === 'flythrough');
  const job = jobType(plan);
  // 16 GB RAM: keep the number of pixels in check.
  const resize = (q: 'fast' | 'balanced' | 'high') => (q === 'fast' ? 2048 : q === 'balanced' ? (n > 400 || big ? 3000 : 4000) : n > 600 ? 3500 : big ? 4800 : -1);
  const split = n > 700 ? [{ name: 'split', value: 400 }, { name: 'split-overlap', value: 120 }] : [];
  const common: OdmOption[] = [{ name: 'auto-boundary', value: true }, ...(fly ? [{ name: 'rolling-shutter', value: true }] : []), ...split];
  const map = (q: 'fast' | 'balanced' | 'high'): OdmOption[] => [
    ...common,
    { name: 'dsm', value: true }, { name: 'dtm', value: q !== 'fast' },
    { name: 'orthophoto-resolution', value: q === 'fast' ? 5 : q === 'balanced' ? 2.5 : 1.5 },
    { name: 'dem-resolution', value: q === 'fast' ? 10 : 5 },
    { name: 'feature-quality', value: q === 'fast' ? 'medium' : 'high' },
    { name: 'pc-quality', value: q === 'fast' ? 'low' : q === 'balanced' ? 'medium' : n > 400 ? 'medium' : 'high' },
    ...(q === 'fast' ? [{ name: 'fast-orthophoto', value: true }, { name: 'skip-3dmodel', value: true }] : [{ name: 'mesh-size', value: q === 'high' ? 300000 : 200000 }]),
  ];
  const model = (q: 'fast' | 'balanced' | 'high'): OdmOption[] => [
    ...common,
    { name: 'feature-quality', value: q === 'fast' ? 'medium' : q === 'balanced' ? 'high' : 'ultra' },
    { name: 'pc-quality', value: q === 'fast' ? 'medium' : q === 'balanced' ? 'high' : n > 300 ? 'high' : 'ultra' },
    { name: 'mesh-size', value: q === 'fast' ? 200000 : q === 'balanced' ? 400000 : 800000 },
    { name: 'mesh-octree-depth', value: q === 'fast' ? 10 : q === 'balanced' ? 11 : 12 },
    { name: 'use-3dmesh', value: true }, { name: 'dsm', value: q !== 'fast' },
    { name: 'pc-filter', value: 2.5 },
  ];
  if (job === 'pano') return [];
  const build = job === 'map' ? map : model;
  const label = job === 'map' ? 'map' : '3D model';
  return (['fast', 'balanced', 'high'] as const).map((q) => ({
    name: `MyMavic4 ${label} — ${q}`, resize: resize(q), options: build(q),
    note: q === 'fast' ? 'Quick check on site or the same evening (about 1 h for a few hundred photos).' : q === 'balanced' ? 'The normal choice: good detail, fits 16 GB of RAM.' : n > 600 ? 'Best quality that still fits 16 GB here: the set is split into overlapping chunks.' : 'Best quality; slowest. Close other programs while it runs.',
  }));
}

export function webodmJson(plan: Plan): string {
  return JSON.stringify(webodmPresets(plan).map((p) => ({ name: p.name, options: p.options })), null, 2);
}

/** Readable settings for WebODM, Postshot and RealityScan. */
export function processingText(plan: Plan, title: string): string {
  const n = photoCount(plan);
  const job = jobType(plan);
  const L: string[] = [];
  L.push(`${title} — processing settings`, `${n} photos planned.`, '');
  if (job === 'pano') {
    L.push('PANORAMA', '- Stitch the P photos as one panorama (flat/planar for a line panorama, cylindrical or spherical for a spot panorama).');
    L.push('- Develop the RAW files with identical settings first (same white balance and exposure for every photo), export 16-bit TIFF, then stitch.');
    L.push('- Expect a very large file: keep the PC free of other work while stitching.');
    return L.join('\r\n') + '\r\n';
  }
  const presets = webodmPresets(plan);
  L.push('WEBODM', 'New task → choose the photos → Options (Edit) → set these, or create a preset with them (the same list is in the _webodm-presets.json file).');
  for (const p of presets) {
    L.push('', `  ${p.name}`, `    ${p.note}`, `    Resize images: ${p.resize > 0 ? `${p.resize} px` : 'no resize'}`);
    for (const o of p.options) L.push(`    ${o.name}: ${o.value}`);
  }
  if (job === 'subject') {
    L.push('', 'GAUSSIAN SPLAT — POSTSHOT (RTX 4070 Ti Super, 16 GB VRAM)');
    L.push('- Import all splat photos (S… files; add F façade and D 70 mm photos only if they share the same exposure).');
    L.push(`- Image selection: ${n > 400 ? 'Best 400 images' : 'all images'}; downscale to 1600 px long side for a test, 2400–3200 px for the final.`);
    L.push('- Training profile: Splat3 (or Splat MCMC for the cleanest edges); max splats 3 M for a test, 5–6 M for the final (fits 16 GB VRAM); 30 k steps.');
    L.push('- Leave "Treat images as sequence" off — the flights are not a video sequence.');
    L.push('', 'GAUSSIAN SPLAT — REALITYSCAN (camera alignment, then train elsewhere or export)');
    L.push('- Alignment: max features per image 40 000, preselector 10 000, image overlap High, detector sensitivity Medium.');
    L.push('- Use the GPS in the photos (drone positions) as priors: absolute accuracy 2–3 m horizontal, 3 m vertical.');
    L.push('- Export the registration (COLMAP format) and the undistorted images for splat training.');
    L.push('', 'RAM: 16 GB is the limit for big sets — prefer 25 MP JPEG for splats; resize 100 MP photos to 4000–5000 px before aligning.');
  } else {
    L.push('', 'Tip: for an orthophoto only, "fast" is enough; use "balanced" or "high" when you also want the 3D model and the terrain/surface heights.');
  }
  return L.join('\r\n') + '\r\n';
}
