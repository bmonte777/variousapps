/* Steep — tea brewing guide. Runs the same in the Android (Capacitor) and Windows (Electron) shells. */
(() => {
"use strict";
const DATA = window.TEA_DATA;
const TEAS = DATA.teas;
const CATS = DATA.categories;
const VERSION = window.STEEP_VERSION || "1.0";
const $ = (s, r = document) => r.querySelector(s);
const el = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- settings ---------- */
const DEF = { skin: "A", mode: "system", cup: 250, sound: true, notify: true, awake: true, sort: "type", favs: [] };
let S = { ...DEF };
try { S = { ...DEF, ...JSON.parse(localStorage.getItem("steep") || "{}") }; } catch (e) {}
const save = () => { try { localStorage.setItem("steep", JSON.stringify(S)); } catch (e) {} };

const SKINS = [
  { id: "A", name: "Chashitsu", note: "Tearoom calm", sw: ["#efe8d6", "#5a7a33", "#a8322a", "#23211c"] },
  { id: "B", name: "Assay Lab", note: "Spec sheet", sw: ["#fbfcfd", "#0f5fa8", "#9bd37b", "#0f1a24"] },
  { id: "C", name: "Liquor", note: "Brew colours", sw: ["#16110c", "#e9a23b", "#8a3a12", "#f6ece0"] },
  { id: "D", name: "Tea Tin", note: "Vintage label", sw: ["#f3ede2", "#b2302b", "#fffaf1", "#1f1a14"] },
  { id: "E", name: "Hourglass", note: "Timer first", sw: ["#f7f7f5", "#111111", "#a3b83a", "#ececea"] }
];
const CUPS = [150, 200, 250, 300, 350, 500];
const RESTEEP_ADD = { "Green": 15, "White": 30, "Yellow": 20, "Oolong": 30, "Black": 60, "Dark & Pu-erh": 30, "Herbal": 60 };
const DOSE_HINT = { chrysanthemum: "5–6 flowers", ginger: "4–5 thin slices", butterflypea: "8–10 flowers" };

/* ---------- mode & skin ---------- */
const root = document.documentElement;
function applyLook() {
  document.body.dataset.skin = S.skin;
  if (S.mode === "system") delete root.dataset.theme; else root.dataset.theme = S.mode;
  const dark = isDark();
  const btn = $("#modeBtn");
  btn.innerHTML = dark
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  btn.setAttribute("aria-label", dark ? "Night mode on. Switch to Day" : "Day mode on. Switch to Night");
  btn.title = dark ? "Night" : "Day";
  const bg = getComputedStyle(document.body).getPropertyValue("--bg").trim();
  $('meta[name="theme-color"]').setAttribute("content", bg || "#1d221f");
  native.statusBar(dark, bg);
}
function isDark() {
  if (root.dataset.theme) return root.dataset.theme === "dark";
  return matchMedia("(prefers-color-scheme: dark)").matches;
}
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => S.mode === "system" && applyLook());
$("#modeBtn").addEventListener("click", () => { S.mode = isDark() ? "light" : "dark"; save(); applyLook(); renderSettings(); });

/* ---------- formatting ---------- */
const mmss = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
function timeRange([a, b]) {
  if (a % 60 === 0 && b % 60 === 0 && a >= 120) return a === b ? `${a / 60} min` : `${a / 60}–${b / 60} min`;
  return a === b ? mmss(a) : `${mmss(a)}–${mmss(b)}`;
}
const tempRange = ([a, b]) => (a === b ? `${a}°` : `${a}–${b}°`);
const cupFor = (t) => (t.cupMl !== 250 ? t.cupMl : S.cup);
function grams(t) { const g = t.cupMl !== 250 ? t.grams : t.grams * S.cup / 250; return Math.round(g * 2) / 2; }
const FR = { 0.25: "¼", 0.5: "½", 0.75: "¾" };
function tsp(t) {
  if (DOSE_HINT[t.id]) return DOSE_HINT[t.id];
  if (!t.tsp) return "";
  let v = t.cupMl !== 250 ? t.tsp : t.tsp * S.cup / 250;
  v = Math.round(v * 4) / 4;
  const w = Math.floor(v), f = +(v - w).toFixed(2);
  const txt = (w ? w : "") + (FR[f] || "") || "¼";
  return `≈ ${txt} tsp`;
}
const fmtG = (g) => (Number.isInteger(g) ? g : g.toFixed(1)) + " g";
const defaultSteep = (t) => Math.round(((t.steepSec[0] + t.steepSec[1]) / 2) / 15) * 15;
const liquorStyle = (t) => `--lq:${t.liquor[0]};--lq2:${t.liquor[1]}`;
const img = (t, cls = "") => (t.photo ? `<img class="${cls}" src="${t.photo.asset}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : "");

/* ---------- list ---------- */
let filterCat = "All", query = "";
const chipsEl = $("#chips");
function renderChips() {
  const counts = Object.fromEntries(CATS.map((c) => [c, TEAS.filter((t) => t.category === c).length]));
  const favN = S.favs.length;
  const items = ["All", ...(favN ? ["★ Favourites"] : []), ...CATS];
  if (!items.includes(filterCat)) filterCat = "All";
  chipsEl.innerHTML = items.map((c) => {
    const n = c === "All" ? TEAS.length : c === "★ Favourites" ? favN : counts[c];
    return `<button class="chip" role="tab" type="button" data-cat="${esc(c)}" aria-selected="${c === filterCat}">${esc(c)}<span class="n">${n}</span></button>`;
  }).join("");
}
chipsEl.addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; filterCat = b.dataset.cat; renderChips(); renderList(); });
$("#q").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); renderList(); });
$("#sort").addEventListener("change", (e) => { S.sort = e.target.value; save(); renderList(); });

function visible() {
  let r = TEAS.filter((t) => filterCat === "All" || (filterCat === "★ Favourites" ? S.favs.includes(t.id) : t.category === filterCat));
  if (query) r = r.filter((t) => [t.name, t.aka, t.origin, t.category, t.notes, t.benefits].join(" ").toLowerCase().includes(query));
  const by = { name: (a, b) => a.name.localeCompare(b.name), temp: (a, b) => a.tempC[0] - b.tempC[0] || a.name.localeCompare(b.name),
    time: (a, b) => a.steepSec[0] - b.steepSec[0] || a.name.localeCompare(b.name),
    type: (a, b) => CATS.indexOf(a.category) - CATS.indexOf(b.category) };
  return r.slice().sort(by[S.sort] || by.type);
}
function renderList() {
  const list = $("#list"), rows = visible();
  $("#empty").hidden = rows.length > 0;
  $("#countLine").textContent = `${TEAS.length} teas · ${S.cup} ml cup`;
  let html = "", last = null;
  for (const t of rows) {
    if (S.sort === "type" && !query && filterCat === "All" && t.category !== last) { html += `<li class="group">${esc(t.category)}</li>`; last = t.category; }
    html += `<li><button class="item" type="button" data-id="${t.id}" style="${liquorStyle(t)}">
      <span class="thumb">${img(t)}</span>
      <span class="txt"><span class="nm">${esc(t.name)}${S.favs.includes(t.id) ? '<span class="fav-dot" aria-label="favourite">★</span>' : ""}</span>
      <span class="mt">${esc(t.origin)} · ${fmtG(grams(t))} · ${timeRange(t.steepSec)}</span></span>
      <span class="temp">${tempRange(t.tempC)}C</span></button></li>`;
  }
  list.innerHTML = html;
}
$("#list").addEventListener("click", (e) => { const b = e.target.closest(".item"); if (b) openDetail(b.dataset.id); });

/* ---------- navigation ---------- */
const stack = [];
function openSheet(view) { view.hidden = false; view.scrollTop = 0; stack.push(view); document.body.style.overflow = "hidden"; }
function closeSheet() {
  const v = stack.pop(); if (!v) return false;
  v.hidden = true; if (v.id === "viewDetail") stopTimer(true);
  if (!stack.length) document.body.style.overflow = "";
  return true;
}
document.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });
$("#settingsBtn").addEventListener("click", () => { renderSettings(); openSheet($("#viewSettings")); });
$("#creditsBtn").addEventListener("click", () => { renderCredits(); openSheet($("#viewCredits")); });

/* ---------- detail ---------- */
let cur = null;
function openDetail(id) {
  cur = TEAS.find((t) => t.id === id); if (!cur) return;
  const t = cur, v = $("#viewDetail");
  const lo = 40, hi = 100, pct = (x) => ((x - lo) / (hi - lo)) * 100;
  const w = Math.max(pct(t.tempC[1]) - pct(t.tempC[0]), 1.5);
  const fav = S.favs.includes(t.id);
  const cr = t.photo ? `Photo: ${esc(t.photo.author)} · ${esc(t.photo.license)} · <a href="${esc(t.photo.source)}" target="_blank" rel="noopener">Wikimedia Commons</a>` : "";
  const maxInf = 1 + t.resteeps;
  v.className = "view sheet detail";
  v.setAttribute("style", liquorStyle(t));
  v.innerHTML = `<div class="inner">
    <div class="hero">${img(t)}
      <div class="float l"><button class="icon-btn" data-close type="button" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg></button></div>
      <div class="float r"><button class="icon-btn ${fav ? "on" : ""}" id="favBtn" type="button" aria-pressed="${fav}" aria-label="Favourite"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/></svg></button></div>
      <div class="credit">${cr}</div>
      <div class="seal" aria-hidden="true">${esc((t.aka && /[぀-鿿]/.test(t.aka) ? t.aka.match(/[぀-鿿]+/)[0] : "茶").slice(0, 4))}</div>
    </div>
    <div class="dbody">
      <div class="dhead plate">
        <h2 class="dname" id="dName">${esc(t.name)}</h2>
        <div class="aka">${[t.aka, t.category, t.origin !== t.category ? t.origin : ""].filter(Boolean).map(esc).join(" · ")}</div>
      </div>
      <div class="stats">
        <div class="stat"><b>${fmtG(grams(t))}</b><span>Leaf</span><small>${esc(tsp(t)) || "&nbsp;"}</small></div>
        <div class="stat"><b>${cupFor(t)} ml</b><span>Water</span><small>${t.cupMl !== 250 ? "bowl" : "1 cup"}</small></div>
        <div class="stat"><b>${tempRange(t.tempC)}C</b><span>Temperature</span><small>${t.tempC[1] >= 100 ? "full boil" : "below boiling"}</small></div>
        <div class="stat"><b>${timeRange(t.steepSec)}</b><span>Steep</span><small>${t.resteeps ? `${t.resteeps} more infusion${t.resteeps > 1 ? "s" : ""}` : "single infusion"}</small></div>
      </div>
      <div class="thermo" aria-label="Water temperature ${tempRange(t.tempC)} Celsius">
        <div class="track"><div class="win" style="left:${pct(t.tempC[0])}%;width:${w}%"></div></div>
        <div class="scale"><span>40°</span><span>60°</span><span>80°</span><span>100°C</span></div>
      </div>
      <div class="benefits"><h3 class="label">Benefits</h3><p>${esc(t.benefits)}</p></div>
      <div><h3 class="label">How to brew</h3><p class="notes">${esc(t.notes)}</p></div>
      <div class="timer" id="timer">
        <div class="head"><span id="infLabel">Infusion 1 of ${maxInf}</span><span id="stateLabel">Ready</span></div>
        <div class="ring"><div><span class="clock" id="clock2">${mmss(defaultSteep(t))}</span></div></div>
        <div class="clock" id="clock">${mmss(defaultSteep(t))}</div>
        <div class="progress"><i></i></div>
        <div class="ctrls">
          <button class="btn" type="button" id="minus" aria-label="15 seconds less">−15 s</button>
          <button class="btn primary" type="button" id="startBtn">Start</button>
          <button class="btn" type="button" id="plus" aria-label="15 seconds more">+15 s</button>
        </div>
        <div class="ctrls">
          <button class="btn" type="button" id="resetBtn">Reset</button>
          <button class="btn" type="button" id="nextBtn" ${maxInf > 1 ? "" : "disabled"}>Next infusion</button>
        </div>
      </div>
    </div></div>`;
  T.inf = 1; T.max = maxInf; T.base = defaultSteep(t); T.total = T.base; T.left = T.base; T.end = 0; T.running = false;
  paintTimer();
  $("#favBtn", v).addEventListener("click", toggleFav);
  $("#startBtn", v).addEventListener("click", startPause);
  $("#resetBtn", v).addEventListener("click", () => setInfusion(T.inf));
  $("#nextBtn", v).addEventListener("click", () => setInfusion(Math.min(T.inf + 1, T.max)));
  $("#minus", v).addEventListener("click", () => adjust(-15));
  $("#plus", v).addEventListener("click", () => adjust(15));
  if (!stack.includes(v)) openSheet(v); else v.scrollTop = 0;
}
function toggleFav() {
  const i = S.favs.indexOf(cur.id);
  if (i >= 0) S.favs.splice(i, 1); else S.favs.push(cur.id);
  save();
  const on = S.favs.includes(cur.id), b = $("#favBtn");
  b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
  toast(on ? `${cur.name} added to favourites` : `${cur.name} removed from favourites`);
  renderChips(); renderList();
}

/* ---------- timer ---------- */
const T = { inf: 1, max: 1, base: 0, total: 0, left: 0, end: 0, running: false, tick: 0, wake: null };
function setInfusion(n) {
  stopTimer(true);
  T.inf = n;
  T.total = T.base + (n - 1) * (RESTEEP_ADD[cur.category] || 30);
  T.left = T.total;
  $("#timer").classList.remove("done");
  paintTimer();
}
function adjust(d) {
  if (T.running) { T.end += d * 1000; T.total = Math.max(5, T.total + d); }
  else { T.total = Math.max(5, T.total + d); T.left = T.total; }
  if (T.running) native.schedule(cur, T.end);
  paintTimer();
}
function startPause() {
  if (T.running) { T.left = Math.max(0, (T.end - Date.now()) / 1000); stopTimer(false); paintTimer(); return; }
  if (T.left <= 0) setInfusion(T.inf);
  audio.unlock();
  T.end = Date.now() + T.left * 1000; T.running = true;
  T.tick = setInterval(tick, 250);
  if (S.notify) native.schedule(cur, T.end);
  if (S.awake) wake(true);
  $("#timer").classList.remove("done");
  paintTimer();
}
function stopTimer(resetLeft) {
  if (T.tick) clearInterval(T.tick);
  T.tick = 0; T.running = false; native.cancel(); wake(false);
  if (resetLeft) T.left = T.total;
}
function tick() {
  T.left = (T.end - Date.now()) / 1000;
  if (T.left <= 0) { T.left = 0; finish(); }
  paintTimer();
}
function finish() {
  if (T.tick) clearInterval(T.tick);
  T.tick = 0; T.running = false; wake(false);
  $("#timer")?.classList.add("done");
  if (S.sound) audio.chime();
  if (!native.isNative && S.notify) native.desktopNotify(cur);
  toast(`${cur.name} is ready`);
}
function paintTimer() {
  const c = $("#clock"), c2 = $("#clock2"); if (!c) return;
  const txt = mmss(Math.ceil(T.left));
  c.textContent = txt; c2.textContent = txt;
  const p = T.total ? (1 - T.left / T.total) * 100 : 0;
  $("#timer").style.setProperty("--p", p.toFixed(2));
  $(".ring").style.setProperty("--p", p.toFixed(2));
  $("#startBtn").textContent = T.running ? "Pause" : T.left <= 0 ? "Brew again" : T.left < T.total ? "Resume" : `Start · ${mmss(T.total)}`;
  $("#infLabel").textContent = `Infusion ${T.inf} of ${T.max}`;
  $("#stateLabel").textContent = T.running ? "Steeping" : T.left <= 0 ? "Ready to pour" : T.left < T.total ? "Paused" : "Ready";
  $("#nextBtn").disabled = T.inf >= T.max;
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && T.running) tick(); });
async function wake(on) {
  try {
    if (on && "wakeLock" in navigator && !T.wake) T.wake = await navigator.wakeLock.request("screen");
    if (!on && T.wake) { await T.wake.release(); T.wake = null; }
  } catch (e) { T.wake = null; }
}

/* ---------- sound ---------- */
const audio = {
  ctx: null,
  unlock() { try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === "suspended") this.ctx.resume(); } catch (e) {} },
  chime() {
    this.unlock(); const ctx = this.ctx; if (!ctx) return;
    [0, 0.45, 0.9].forEach((d, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = [880, 1175, 1568][i];
      g.gain.setValueAtTime(0.0001, ctx.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 1.2);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 1.3);
    });
  }
};

/* ---------- native bridges ---------- */
const Cap = window.Capacitor;
const P = Cap?.Plugins || {};
const native = {
  isNative: !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform()),
  async schedule(t, endMs) {
    if (!this.isNative || !P.LocalNotifications || !S.notify) return;
    try {
      const perm = await P.LocalNotifications.checkPermissions();
      if (perm.display !== "granted") { const r = await P.LocalNotifications.requestPermissions(); if (r.display !== "granted") return; }
      await P.LocalNotifications.cancel({ notifications: [{ id: 7 }] }).catch(() => {});
      await P.LocalNotifications.schedule({ notifications: [{ id: 7, title: `${t.name} is ready`, body: "Time to pour.", schedule: { at: new Date(endMs), allowWhileIdle: true } }] });
    } catch (e) {}
  },
  cancel() { if (this.isNative && P.LocalNotifications) P.LocalNotifications.cancel({ notifications: [{ id: 7 }] }).catch(() => {}); },
  desktopNotify(t) {
    try {
      if (!("Notification" in window)) return;
      const show = () => new Notification(`${t.name} is ready`, { body: "Time to pour.", silent: true });
      if (Notification.permission === "granted") show();
      else if (Notification.permission !== "denied") Notification.requestPermission().then((p) => p === "granted" && show());
    } catch (e) {}
  },
  statusBar(dark, bg) {
    if (!this.isNative || !P.StatusBar) return;
    try { P.StatusBar.setStyle({ style: dark ? "DARK" : "LIGHT" }); P.StatusBar.setBackgroundColor({ color: bg && bg.startsWith("#") && bg.length === 7 ? bg : (dark ? "#111111" : "#ffffff") }); } catch (e) {}
  }
};
if (native.isNative && P.App) P.App.addListener("backButton", () => { if (!closeSheet()) P.App.exitApp(); });

/* ---------- settings & credits ---------- */
function renderSettings() {
  $("#skins").innerHTML = SKINS.map((k) => `<button class="skin" type="button" data-skin="${k.id}" aria-pressed="${S.skin === k.id}">
    <span class="sw">${k.sw.map((c) => `<i style="background:${c}"></i>`).join("")}</span>
    <span class="nm">${k.id} · ${k.name}<small>${k.note}</small></span></button>`).join("");
  $("#modeSeg").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === S.mode));
  $("#cupSeg").innerHTML = CUPS.map((c) => `<button type="button" data-cup="${c}" aria-pressed="${S.cup === c}">${c} ml</button>`).join("");
  $("#optSound").checked = S.sound; $("#optNotify").checked = S.notify; $("#optAwake").checked = S.awake;
  $("#creditCount").textContent = `${TEAS.filter((t) => t.photo).length} photos`;
  $("#ver").textContent = VERSION;
}
$("#skins").addEventListener("click", (e) => { const b = e.target.closest(".skin"); if (!b) return; S.skin = b.dataset.skin; save(); applyLook(); renderSettings(); });
$("#modeSeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.mode = b.dataset.mode; save(); applyLook(); renderSettings(); });
$("#cupSeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.cup = +b.dataset.cup; save(); renderSettings(); renderList(); });
$("#optSound").addEventListener("change", (e) => { S.sound = e.target.checked; save(); if (S.sound) { audio.unlock(); audio.chime(); } });
$("#optNotify").addEventListener("change", (e) => {
  S.notify = e.target.checked; save();
  if (S.notify && !native.isNative && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
  if (S.notify && native.isNative && P.LocalNotifications) P.LocalNotifications.requestPermissions().catch(() => {});
});
$("#optAwake").addEventListener("change", (e) => { S.awake = e.target.checked; save(); });
function renderCredits() {
  $("#credits").innerHTML = TEAS.filter((t) => t.photo).map((t) => `<li style="${liquorStyle(t)}"><span class="thumb">${img(t)}</span>
    <span class="ct"><b>${esc(t.name)}${t.photo.publicDomain ? '<span class="pd">PUBLIC DOMAIN</span>' : ""}</b>
    ${esc(t.photo.author)} · ${esc(t.photo.license)} · <a href="${esc(t.photo.source)}" target="_blank" rel="noopener">source</a></span></li>`).join("");
}

/* ---------- toast ---------- */
let toastT = 0;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); }

/* ---------- boot ---------- */
$("#sort").value = S.sort;
applyLook(); renderChips(); renderList(); renderSettings();
})();
