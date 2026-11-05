# StackDock

A floating dock of **folder stacks** for Windows 11, for keeping files organised. Click a stack and its files open as a grid beside the dock, like stacks on a Mac. Windows only.

It also has a **Controls** panel (monitor brightness, volume, display mode, battery, Windows settings shortcuts) and a **Day / Night / Auto** display mode that every window follows.

## Install

1. Open the repo's **Releases** page and the `stackdock-latest` release.
2. Download **StackDock-Setup.exe** and run it.
3. StackDock opens its Settings window the first time so you can make your first stack. After that it lives in the tray.

## Using it

- **Make a stack:** Settings → Stacks → **New**. Name it, then **Add folders…** (its live contents show in the stack) or **Add files or apps…** (single items). Each source can be *Contents* (what is inside a folder) or *Itself* (the folder or file as one item).
- **Fast way:** drag folders or files from File Explorer onto a stack (adds to it) or onto an empty part of the dock (makes a new stack).
- **Open a stack:** click it. Click a file to open it; click a folder to browse inside, with a back button. Use the filter box, the grid/list buttons and the sort button at the top.
- **Right-click** a stack for open, edit and remove; right-click a file for open, show in File Explorer, copy path; right-click the dock for new stack, Day / Night mode, hide and quit.
- **Tray icon:** left-click shows or hides the dock; right-click for Settings, Day / Night / Auto and Quit. Closing the Settings window keeps StackDock running.

### Day / Night mode
Settings (bottom of the left menu), the Controls panel, the stack popup (sun / moon button), the dock's right-click menu and the tray menu all switch between **Day**, **Night** and **Auto** (follows Windows).

### Controls panel
Press the sliders button at the end of the dock.

| Control | Notes |
|---|---|
| Monitor brightness | One slider per monitor. External monitors need **DDC/CI** switched on in the monitor's own menu. Laptop screens use the built-in Windows control. |
| Volume and mute | Master volume of the current sound output. |
| Display mode | PC screen only, Duplicate, Extend, Second screen only (same as Win + P). |
| Battery | Shown on laptops and tablets. |
| Windows settings | Buttons that open Display, Sound, Wi-Fi, Bluetooth, Night light, Power and Notifications. |

Each part can be switched off in Settings → Controls.

### Dock settings
Position (bottom, left, right, top), icon size, magnify on hover, auto-hide, show the Controls button, start with Windows.

## Build (for development)

`npm install`, `npm test`, `npm run check`, `npm run build`, then `npm run tauri -- build`. The GitHub Actions workflow `.github/workflows/stackdock.yml` builds the installers on every push that touches `stackdock/`. `npm run shots` makes design screenshots of the three views in `docs/screens/`.

## How it is built

Tauri 2 (Rust) with a Svelte 5 front end. The dock, stack popup and Settings are three windows of one app. Rust owns the always-on-top dock window, the tray, shell icons and thumbnails (`IShellItemImageFactory`), folder listing and the system controls (DDC/CI brightness, Core Audio volume, `DisplaySwitch.exe`, battery status).
