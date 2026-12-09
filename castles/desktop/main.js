// Castles for Windows — Electron shell around the shared web app.
const { app, BrowserWindow, shell, Menu, nativeTheme } = require("electron");
const path = require("path");

app.setAppUserModelId("com.bmonte.castles");
if (!app.requestSingleInstanceLock()) app.quit();

let win;
function create() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 560,
    title: "Castles of Portugal and Spain",
    icon: path.join(__dirname, "..", "assets", "icon.png"),
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#14120f" : "#f6f3ec",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "..", "web", "index.html"));
  // Google Maps, OpenStreetMap and Wikidata links open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file://")) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(false));
}
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(create);
app.on("window-all-closed", () => app.quit());
