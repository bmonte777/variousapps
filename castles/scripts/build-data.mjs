// Wraps the JSON data as plain scripts so the page also works from file:// (Windows app).
import { readFileSync, writeFileSync } from "node:fs";
for (const [name, global] of [["castles", "CASTLES"], ["geo", "GEO"]]) {
  const data = JSON.parse(readFileSync(`web/data/${name}.json`, "utf8"));
  writeFileSync(`web/data/${name}.js`, `window.${global}=${JSON.stringify(data)};\n`);
  console.log(`web/data/${name}.js: ${Array.isArray(data) ? data.length : 0} records`);
}
