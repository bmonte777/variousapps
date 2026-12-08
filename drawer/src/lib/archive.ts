// Turns the flat entry list of an archive into folders you can walk through. Pure.
import type { ArchiveEntry } from './types';

export function normalizeInner(p: string): string {
  return p.replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^\/+/, '').replace(/\/+$/, '');
}

export function innerParent(p: string): string {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
}

/** Map of folder path ("" = top) to its direct children. Folders missing from the archive are invented. */
export function indexArchive(entries: ArchiveEntry[]): Map<string, ArchiveEntry[]> {
  const byPath = new Map<string, ArchiveEntry>();
  const put = (e: ArchiveEntry) => {
    const prev = byPath.get(e.path);
    if (!prev || (e.isDir && !prev.isDir)) byPath.set(e.path, e);
  };
  for (const raw of entries) {
    const path = normalizeInner(raw.path);
    if (!path) continue;
    put({ ...raw, path });
    // make sure every folder above it exists
    let up = innerParent(path);
    while (up) {
      if (!byPath.has(up)) put({ path: up, isDir: true, size: 0, mtime: raw.mtime });
      up = innerParent(up);
    }
  }
  const tree = new Map<string, ArchiveEntry[]>();
  tree.set('', []);
  for (const e of byPath.values()) {
    const par = innerParent(e.path);
    if (!tree.has(par)) tree.set(par, []);
    tree.get(par)!.push(e);
    if (e.isDir && !tree.has(e.path)) tree.set(e.path, []);
  }
  return tree;
}

export function archiveSize(entries: ArchiveEntry[]): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const e of entries) if (!e.isDir) (files++, (bytes += e.size));
  return { files, bytes };
}
