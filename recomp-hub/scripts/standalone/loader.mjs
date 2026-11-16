// Node module hooks that run the standalone ShiftClock and Kettle code (shiftclock/src/lib and
// kettle/src/lib, unchanged) in the tests, as several separate "devices":
//  - `<file>.svelte.ts` (Svelte 5 runes modules) are compiled with Svelte's own compileModule after
//    TypeScript turns them into JavaScript; plain `.ts` files go through TypeScript too;
//  - extensionless imports ('./data.svelte', './github') resolve as Vite resolves them;
//  - a `?dev=<name>` on the entry is passed down to every file it imports, so each device gets its
//    own copy of every module (its own store, settings and sync state);
//  - the browser-only packages they import are replaced by small stand-ins: @capacitor/* (not on a
//    phone), @tauri-apps/* (not on Windows) and idb (IndexedDB → an in-memory store per device).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileModule } from 'svelte/compiler';
import ts from 'typescript';

const HUB = new URL('../../', import.meta.url); // recomp-hub/
const REPO = new URL('../../../', import.meta.url); // variousapps/
// the standalone apps' source, and Recomp Hub's own (so a hub device runs the app's real sync code)
const APPS = [new URL('shiftclock/src/', REPO).href, new URL('kettle/src/', REPO).href, new URL('src/', HUB).href];
const STUB = new URL('./stubs/', import.meta.url);
const STUBS = { '@capacitor/core': 'capacitor.mjs', idb: 'idb.mjs' };

const inApps = (url) => url && APPS.some((a) => url.startsWith(a));
const devOf = (url) => (url && url.includes('?') ? new URL(url).search : '');

export async function resolve(specifier, context, next) {
  const parent = context.parentURL;
  if (!inApps(parent?.split('?')[0]) && !parent?.startsWith(STUB.href)) return next(specifier, context);
  const dev = devOf(parent);
  if (specifier.startsWith('.')) {
    const base = fileURLToPath(new URL(specifier, parent.split('?')[0]));
    for (const ext of ['', '.ts', '.svelte.ts', '.js']) {
      const p = base + ext;
      if (existsSync(p) && statSync(p).isFile()) return { url: pathToFileURL(p).href + dev, shortCircuit: true };
    }
  }
  const stub = STUBS[specifier] || (specifier.startsWith('@capacitor/') ? 'capacitor-plugin.mjs' : specifier.startsWith('@tauri-apps/') ? 'tauri.mjs' : null);
  if (stub) return { url: new URL(stub, STUB).href + dev, shortCircuit: true };
  // svelte and the rest come from recomp-hub's node_modules
  return next(specifier, { ...context, parentURL: new URL('package.json', HUB).href });
}
export async function load(url, context, next) {
  const path = url.split('?')[0];
  if (inApps(path) && path.endsWith('.ts')) {
    let code = ts.transpileModule(readFileSync(fileURLToPath(path), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: false, useDefineForClassFields: true } }).outputText;
    if (path.endsWith('.svelte.ts')) code = compileModule(code, { filename: fileURLToPath(path), generate: 'client', dev: false }).js.code;
    return { format: 'module', source: code, shortCircuit: true };
  }
  return next(url, context);
}
