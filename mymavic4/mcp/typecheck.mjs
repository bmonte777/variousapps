// Type-check the MCP code. Messages about the app's own files (../src) are left to the app's svelte-check.
import { execSync } from 'node:child_process';
let out = '';
try { execSync('npx tsc -p tsconfig.json', { stdio: 'pipe' }); } catch (e) { out = String(e.stdout); }
const mine = out.split('\n').filter((l) => /error TS/.test(l) && !l.startsWith('../src/'));
if (mine.length) { console.error(mine.join('\n')); process.exit(1); }
console.log('MCP types OK');
