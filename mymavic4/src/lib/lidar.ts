/**
 * Fetch DGT LiDAR tiles around a place (Windows app: signed-in download through the Rust side,
 * cached on disk) and turn them into a LidarModel for the engine.
 */
import { fromArrayBuffer } from 'geotiff';
import { LidarModel, Mosaic, LocalFrame, bboxLL, inMainlandPortugal, type LatLon, type Raster } from './engine';
import { isTauri } from './platform';
import { settings } from './state.svelte';

async function invoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const { invoke: inv } = await import('@tauri-apps/api/core');
  return inv<T>(cmd, args);
}

export type LidarRes = '2m' | '50cm';

export function lidarReady(): { ok: boolean; why: string } {
  if (!isTauri) return { ok: false, why: 'LiDAR heights work in the Windows app.' };
  if (!settings.dgtUser || !settings.dgtPassword) return { ok: false, why: 'Add your free DGT account in Settings to use LiDAR heights.' };
  return { ok: true, why: '' };
}

interface StacFeature { id: string; collection?: string; bbox?: number[]; assets?: Record<string, { href: string; type?: string }> }

function tiffAsset(f: StacFeature): string | null {
  for (const a of Object.values(f.assets ?? {})) {
    if (!a?.href) continue;
    if (/tiff?/i.test(a.type ?? '') || /\.tiff?(\?|$)/i.test(a.href)) return a.href;
  }
  const any = Object.values(f.assets ?? {}).find((a) => a?.href);
  return any?.href ?? null;
}

async function decode(bytes: ArrayBuffer): Promise<Raster> {
  const tiff = await fromArrayBuffer(bytes);
  const img = await tiff.getImage();
  const [ox, oy] = img.getOrigin();
  const [rx, ry] = img.getResolution();
  const ras = await img.readRasters({ interleave: true });
  const nd = img.getGDALNoData();
  return { x0: ox, y0: oy, res: Math.abs(rx), w: img.getWidth(), h: img.getHeight(), data: ras as unknown as ArrayLike<number>, nodata: nd ?? null, ...(ry > 0 ? { y0: oy + img.getHeight() * ry } : {}) };
}

const memory = new Map<string, Raster>();

async function tilesFor(collection: string, box: [number, number, number, number], onProgress?: (msg: string) => void): Promise<Raster[]> {
  const user = settings.dgtUser, password = settings.dgtPassword;
  const json = await invoke<string>('dgt_search', { user, password, bbox: box, collection });
  const feats = (JSON.parse(json).features ?? []) as StacFeature[];
  // Keep the newest version of each tile (names end in _v01, _v02 when DGT corrects a tile).
  const byTile = new Map<string, StacFeature>();
  for (const f of feats) {
    const key = f.id.replace(/_v\d+$/i, '');
    const prev = byTile.get(key);
    if (!prev || f.id > prev.id) byTile.set(key, f);
  }
  const out: Raster[] = [];
  let i = 0;
  for (const f of byTile.values()) {
    i++;
    const url = tiffAsset(f);
    if (!url) continue;
    if (memory.has(f.id)) { out.push(memory.get(f.id)!); continue; }
    onProgress?.(`Downloading LiDAR ${collection} tile ${i} of ${byTile.size}…`);
    const bytes = await invoke<ArrayBuffer>('dgt_tile', { user, password, url, name: f.id });
    const r = await decode(bytes instanceof ArrayBuffer ? bytes : new Uint8Array(bytes as unknown as number[]).buffer);
    memory.set(f.id, r);
    out.push(r);
  }
  return out;
}

/** LiDAR around a point (radius in metres). Null when not available (outside Portugal, no account). */
export async function lidarAround(centre: LatLon, radius: number, frameOrigin: LatLon, onProgress?: (msg: string) => void): Promise<LidarModel | null> {
  if (!lidarReady().ok || !inMainlandPortugal(centre)) return null;
  const res: LidarRes = settings.lidarRes ?? '2m';
  const box = bboxLL(centre, radius);
  const [dsm, dtm] = [await tilesFor(`MDS-${res}`, box, onProgress), await tilesFor(`MDT-${res}`, box, onProgress)];
  if (!dsm.length || !dtm.length) return null;
  return new LidarModel(new Mosaic(dsm), new Mosaic(dtm), new LocalFrame(frameOrigin));
}

export async function dgtLoginTest(): Promise<void> {
  await invoke('dgt_login', { user: settings.dgtUser, password: settings.dgtPassword });
}
export async function lidarCacheInfo(): Promise<{ bytes: number; tiles: number }> {
  if (!isTauri) return { bytes: 0, tiles: 0 };
  const [bytes, tiles] = await invoke<[number, number]>('dgt_cache_info', {});
  return { bytes, tiles };
}
export async function lidarCacheClear(): Promise<void> {
  memory.clear();
  if (isTauri) await invoke('dgt_cache_clear', {});
}
