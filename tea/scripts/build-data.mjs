// Turns web/teas.json into web/teas.js (loaded with a <script> tag so it works from file:// in Electron too).
import { readFileSync, writeFileSync } from "node:fs";
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
const data = readFileSync(new URL("../web/teas.json", import.meta.url), "utf8");
JSON.parse(data); // validate
writeFileSync(new URL("../web/teas.js", import.meta.url),
  `window.STEEP_VERSION=${JSON.stringify(process.env.STEEP_VERSION || pkg.version)};\nwindow.TEA_DATA=${data.trim()};\n`);
console.log("teas.js written");
