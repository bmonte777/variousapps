// Downloads each tea's Wikimedia Commons photo (720 px wide) into web/img/<id>.jpg. Skips files that already exist.
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from "node:fs";
const data = JSON.parse(readFileSync(new URL("../web/teas.json", import.meta.url)));
const dir = new URL("../web/img/", import.meta.url);
mkdirSync(dir, { recursive: true });
const UA = "SteepTeaApp/1.0 (personal build; https://github.com/bmonte777/variousapps)";
const jobs = data.teas.filter((t) => t.photo);
let ok = 0, fail = [];
async function get(t) {
  const out = new URL(`${t.id}.jpg`, dir);
  if (existsSync(out) && statSync(out).size > 2000) { ok++; return; }
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(t.photo.download, { headers: { "User-Agent": UA }, redirect: "follow" });
      if (r.status === 429) { await new Promise((s) => setTimeout(s, 3000 * (i + 1))); continue; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 2000) throw new Error("too small");
      writeFileSync(out, buf); ok++; return;
    } catch (e) { if (i === 3) fail.push(`${t.id}: ${e.message}`); await new Promise((s) => setTimeout(s, 1500)); }
  }
}
const q = [...jobs];
await Promise.all(Array.from({ length: 3 }, async () => { while (q.length) await get(q.shift()); }));
console.log(`photos: ${ok}/${jobs.length} ok`);
if (fail.length) console.log("missing (app shows colour swatch instead):\n" + fail.join("\n"));
