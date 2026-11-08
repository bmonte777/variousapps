# StackDock

A floating dock of **folder stacks** for Windows 11, for keeping files organised. Click a stack and its files open as a grid beside the dock, like stacks on a Mac. Windows only.

It also has a **Controls** panel (monitor brightness, volume, Wi-Fi, Bluetooth, taskbar auto-hide, power mode, display mode, battery) and a **Day / Night / Auto** display mode that every window follows. Each stack can also be pinned to the **Windows taskbar** as one icon.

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

### Taskbar stacks
Each stack can have its own icon on the Windows taskbar, so a whole stack is one taskbar icon instead of many app icons.

1. Open Settings → Stacks, pick a stack and switch on **Pin this stack to the taskbar**. (You can also right-click a stack on the dock and choose **Pin to taskbar**.)
2. Click the new taskbar icon to open that stack beside the taskbar.
3. Edit the stack's name, colour or symbol and the taskbar icon updates a moment later.
4. To remove it, switch the pin off, or right-click the stack and choose **Remove from taskbar**.

StackDock does not remove your existing app pins. Remove those yourself (right-click → Unpin) if you don't want them any more.

### Controls panel
Press the sliders button at the end of the dock.

| Control | Notes |
|---|---|
| Monitor brightness | One slider per monitor. External monitors need **DDC/CI** switched on in the monitor's own menu. Laptop screens use the built-in Windows control. |
| Volume and mute | Master volume of the current sound output. |
| Display mode | PC screen only, Duplicate, Extend, Second screen only (same as Win + P). |
| Battery | Shown on laptops and tablets. |
| Wi-Fi and Bluetooth | Switches that turn the radios on or off. Shown as unavailable when the PC has no such radio. |
| Hide taskbar | Turns the Windows taskbar auto-hide on or off. |
| Power mode | Saver, Balanced or Performance (the Windows power plan). |
| More Windows settings | Buttons for the few options Windows gives no direct control for: Display resolution and scale, Sound output, Night light and Notifications. |

Each part can be switched off in Settings → Controls. Radios and power modes are changed directly by StackDock, so you should not need Windows Settings for them.

### Dock settings
Position (bottom, left, right, top), icon size, magnify on hover, auto-hide, **hide behind other apps** (the dock disappears while another app is in front and comes back on the desktop, or when the pointer reaches it), show the Controls button, start with Windows.

### Moving the dock
Press the empty background of the dock (not an icon) and drag it anywhere on the screen. When you let go, it snaps to the nearest screen edge and stays where you dropped it along that edge. Choosing a position in Settings → Dock puts it back in the middle of that edge.

### Updating
Run the new **StackDock-Setup.exe** over the existing install. Your stacks, settings and taskbar pins are kept: they are stored in your user profile folder (`%APPDATA%\pt.brunomonte.stackdock`), which the installer does not change.

## Build (for development)

`npm install`, `npm test`, `npm run check`, `npm run build`, then `npm run tauri -- build`. The GitHub Actions workflow `.github/workflows/stackdock.yml` builds the installers on every push that touches `stackdock/`. `npm run shots` makes design screenshots of the three views in `docs/screens/`.

## How it is built

Tauri 2 (Rust) with a Svelte 5 front end. The dock, stack popup and Settings are three windows of one app. Rust owns the always-on-top dock window, the tray, shell icons and thumbnails (`IShellItemImageFactory`), folder listing and the system controls (DDC/CI brightness, Core Audio volume, `DisplaySwitch.exe`, battery status).
