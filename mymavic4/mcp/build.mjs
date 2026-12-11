// Bundles the MCP server and the app's planner (src/lib) into one file: dist/server/index.js.
// App modules that need Svelte or Tauri are swapped for Node versions in src/shims.
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shim = (n) => path.join(here, 'src/shims', n);
const appLib = path.resolve(here, '../src/lib');

const swap = {
  name: 'mymavic4-shims',
  setup(b) {
    b.onResolve({ filter: /^@tauri-apps\/api\/core$/ }, () => ({ path: shim('tauri-core.ts') }));
    b.onResolve({ filter: /^@tauri-apps\// }, (a) => ({ errors: [{ text: `Tauri module ${a.path} is not available in the MCP server (imported by ${a.importer})` }] }));
    b.onResolve({ filter: /^\.\/(state|session)\.svelte$|^\.\/platform$/ }, (a) => {
      if (!path.resolve(a.resolveDir).startsWith(appLib)) return undefined;
      const name = a.path.includes('state') ? 'state.ts' : a.path.includes('session') ? 'session.ts' : 'platform.ts';
      return { path: shim(name) };
    });
  },
};

await build({
  entryPoints: [path.join(here, 'src/server.ts')],
  outfile: path.join(here, 'dist/server/index.js'),
  bundle: true,
  platform: 'node',
  target: 'node18',
  format: 'esm',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  plugins: [swap],
  logLevel: 'warning',
  legalComments: 'none',
  minify: false,
  sourcemap: false,
});
console.log('built dist/server/index.js');
