// Downloads each tea's Wikimedia Commons photo (720 px wide) into public/tea/img/<id>.jpg, so the
// built app carries them (they work offline). Same photos, sizes and rules as Steep's own
// tea/scripts/fetch-images.mjs; files already there are skipped (CI keeps them in its cache).
// A photo that can't be fetched is left out and the app shows the tea's colours instead, as Steep does.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../../tea/web/teas.json', import.meta.url)));
const dir = new URL('../public/tea/img/', import.meta.url);
mkdirSync(dir, { recursive: true });
const UA = 'RecompHub/1.0 (personal build of Steep tea photos; https://github.com/bmonte777/variousapps)';
const jobs = data.teas.filter((t) => t.photo);
let ok = 0;
const fail = [];
async function get(t) {
  const out = new URL(t.photo.asset.replace(/^img\//, ''), dir);
  if (existsSync(out) && statSync(out).size > 2000) {
    ok++;
    return;
  }
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(t.photo.download, { headers: { 'User-Agent': UA }, redirect: 'follow' });
      if (r.status === 429) {
        await new Promise((s) => setTimeout(s, 3000 * (i + 1)));
        continue;
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 2000) throw new Error('too small');
      writeFileSync(out, buf);
      ok++;
      return;
    } catch (e) {
      if (i === 3) fail.push(`${t.id}: ${e.message}`);
      await new Promise((s) => setTimeout(s, 1500));
    }
  }
}
const q = [...jobs];
await Promise.all(Array.from({ length: 3 }, async () => {
  while (q.length) await get(q.shift());
}));
console.log(`tea photos: ${ok}/${jobs.length} ok`);
if (fail.length) console.log('missing (the app shows the tea colours instead):\n' + fail.join('\n'));
