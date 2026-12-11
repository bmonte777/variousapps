/**
 * Link with "MyMavic4 for Claude" (the Claude desktop extension), Windows only.
 *
 * Folder: %APPDATA%\pt.brunomonte.mymavic4\claude
 *   settings.json  — this app's settings (map key, DGT account, filters, defaults, presets), so the
 *                    extension needs no setup of its own
 *   projects.json  — this app's project list, so Claude can see and re-plan them
 *   inbox\*.json   — projects Claude planned; imported here (newest edit wins), then removed
 *   uploads.json   — missions Claude loaded onto the controller (shown under "Loaded before")
 */
import { isTauri, isAndroid } from './platform';
import type { UploadRecord } from './engine';

export const bridgeOn = isTauri && !isAndroid;

async function dir(): Promise<string> {
  const { appDataDir, join } = await import('@tauri-apps/api/path');
  return join(await appDataDir(), 'claude');
}

async function writeText(name: string, text: string) {
  const { writeFile, mkdir, rename } = await import('@tauri-apps/plugin-fs');
  const { join } = await import('@tauri-apps/api/path');
  const d = await dir();
  await mkdir(d, { recursive: true });
  const tmp = await join(d, `${name}.tmp`);
  await writeFile(tmp, new TextEncoder().encode(text));
  await rename(tmp, await join(d, name));
}

async function readText(path: string): Promise<string | null> {
  try {
    const { readFile } = await import('@tauri-apps/plugin-fs');
    return new TextDecoder().decode(await readFile(path));
  } catch { return null; }
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
function later(name: string, fn: () => Promise<void>) {
  clearTimeout(timers.get(name));
  timers.set(name, setTimeout(() => { fn().catch(() => undefined); }, 400));
}

/** Share the settings the planner uses (debounced). */
export function shareSettings(s: Record<string, unknown>) {
  if (!bridgeOn) return;
  const { maptilerKey, dgtUser, dgtPassword, lidarRes, lidarAuto, nds, cpl, fps, defaults, presets } = s;
  const data = JSON.stringify({ maptilerKey, dgtUser, dgtPassword, lidarRes, lidarAuto, nds, cpl, fps, defaults, presets, savedAt: new Date().toISOString() }, null, 1);
  later('settings', () => writeText('settings.json', data));
}

/** Share the project list (debounced). */
export function shareProjects(projects: unknown[]) {
  if (!bridgeOn) return;
  const data = JSON.stringify(projects);
  later('projects', () => writeText('projects.json', data));
}

/** Projects Claude planned since the last look. Each file is removed once read. */
export async function takeInbox<T extends { id: string; updatedAt: string }>(): Promise<T[]> {
  if (!bridgeOn) return [];
  const { readDir, remove } = await import('@tauri-apps/plugin-fs');
  const { join } = await import('@tauri-apps/api/path');
  const inbox = await join(await dir(), 'inbox');
  let entries: { name: string; isFile: boolean }[];
  try { entries = await readDir(inbox); } catch { return []; }
  const out: T[] = [];
  for (const e of entries) {
    if (!e.isFile || !e.name.endsWith('.json')) continue;
    const path = await join(inbox, e.name);
    const text = await readText(path);
    if (text == null) continue;
    try {
      const p = JSON.parse(text) as T;
      if (p && p.id && p.updatedAt) out.push(p);
    } catch { continue; } // half-written: try again next time
    await remove(path).catch(() => undefined);
  }
  return out;
}

/** Controller loads Claude made (for the Controller page's "Loaded before" list). */
export async function claudeUploads(): Promise<UploadRecord[]> {
  if (!bridgeOn) return [];
  const { join } = await import('@tauri-apps/api/path');
  const text = await readText(await join(await dir(), 'uploads.json'));
  try { return text ? (JSON.parse(text) as UploadRecord[]) : []; } catch { return []; }
}
