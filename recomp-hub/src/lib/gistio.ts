// Reading and writing the shared Gists. The modules' sync code (copied from the standalone apps)
// calls readGist()/writeGist() exactly as it did there; here every write is checked by guard.ts
// against what was read from the same Gist in the same sync, so a write can never come first,
// add a new file, shrink a file or empty it.

import type { GistKind } from './gistcheck';
import { readGistTexts, updateGistFiles, type GistFile } from './github';
import { guardWrite, type LucidContext } from './guard';
import { settings } from './settings.svelte';

const lastRead: Partial<Record<GistKind, { at: number; texts: Record<string, string>; version: string | null }>> = {};

/** How long a read counts as "this sync" for the write that follows it. */
const READ_VALID_MS = 2 * 60_000;

export function gistIdFor(kind: GistKind): string {
  return (settings.gists[kind] || '').trim();
}

/** Reads the Gist (or one of its earlier versions, `sha`) — every write is checked against the last read. */
export async function readGist(kind: GistKind, sha?: string): Promise<Record<string, GistFile>> {
  const id = gistIdFor(kind);
  const { gist, texts } = await readGistTexts(id, settings.githubToken, sha);
  lastRead[kind] = { at: Date.now(), texts, version: gist.history?.[0]?.version ?? null };
  const out: Record<string, GistFile> = {};
  for (const [name, f] of Object.entries(gist.files || {})) out[name] = { ...f, filename: name, content: texts[name] ?? f.content, truncated: false };
  return out;
}

/** The Gist version the last read saw (LucidField checks it after uploading). */
export function lastVersion(kind: GistKind): string | null {
  return lastRead[kind]?.version ?? null;
}

export async function writeGist(kind: GistKind, files: Record<string, string | null>, ctx: LucidContext = {}): Promise<{ version: string }[]> {
  const read = lastRead[kind];
  if (!read || Date.now() - read.at > READ_VALID_MS) throw new Error('read the Gist first (pull before push)');
  const out: Record<string, string> = {};
  for (const [name, text] of Object.entries(files)) {
    if (text == null) throw new Error(`${name}: files are never deleted`);
    out[name] = text;
  }
  guardWrite(kind, out, read.texts, Date.now(), ctx);
  const history = await updateGistFiles(gistIdFor(kind), out, settings.githubToken);
  // what is in the Gist now: a second write in the same sync is checked against it
  lastRead[kind] = { at: Date.now(), texts: { ...read.texts, ...out }, version: history[0]?.version ?? null };
  return history;
}
