# Hush

A quiet web browser for Android and Windows. Fast pages, smooth video, bookmarks that follow you between devices — and none of the accounts, telemetry, ads or trackers.

## What it does

- **Blocks ads and trackers** with the Hagezi Pro list (about 230,000 domains), checked on every request. Update the list any time from Settings. Switch blocking off per site from the shield button.
- **Secure by default:** http links are upgraded to https; if a site has no https you get a clear page with an "open insecure version" button.
- **Cleans links:** tracking codes such as `utm_*`, `fbclid` and `gclid` are removed before a page loads.
- **Private search:** DuckDuckGo by default; Brave, Startpage, Qwant, Google and Bing are one tap away.
- **Video that behaves:** full screen, picture stays smooth, nothing starts playing on its own.
- **Bookmarks:** star a page, search, edit, export (standard bookmarks.html), and sync through your own secret GitHub Gist.
- **Bookmarks bar** under the address bar, with folders as drop-down menus; turn it on or off in the menu, in Settings, or with `Ctrl+Shift+B` on Windows.
- **Import from other browsers:** on Windows, Hush reads Chrome, Edge, Firefox, Brave, Opera, Opera GX, Vivaldi, Chromium, LibreWolf, Waterfox, Floorp and Zen directly (all profiles; the other browser can stay open). Their bookmarks bar becomes Hush's bar. On Android, import a bookmarks file, or import on the PC and sync.
- **Home, bookmark star and Print:** Home returns the tab to Hush's start page (Back goes back to the page). Print saves the page as a PDF with one click on Windows (`Ctrl+P` opens the print preview with your printers); on Android, Menu → Print or save as PDF opens Android's print screen, where Save as PDF is one of the printers.
- **Search with…:** select text and right-click (Windows) or use the selection toolbar (Android) to search it with your default engine or pick another one: DuckDuckGo, Brave, Startpage, Qwant, Google, Bing, Wikipedia, YouTube or OpenStreetMap. A selected address opens straight in a new tab.
- **Day and Night** look, or follow the system. One clean design, nothing to configure.
- **No accounts, no analytics, no crash reports sent anywhere.** Everything stays on the device.

## Install

Open the **hush-latest** release of this repository.

- **Android:** download `Hush.apk`, open it and allow the install.
- **Windows:** download `Hush-Setup.exe` and open it — no admin rights needed. Hush then appears in Windows' Default apps, so you can make it your browser. `Hush-portable-win-x64.zip` runs without installing. Needs the Edge WebView2 runtime, already part of current Windows 10 and 11.
- **Hangar** lists Hush and keeps it up to date on both devices.

## Sync bookmarks between devices

1. On github.com, open **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token**. Tick only **gist**, generate, and copy the token.
2. In Hush open **Settings → Bookmark sync**, paste the token and tap **Sync now**. A secret gist called `hush-bookmarks.json` is created.
3. On your other devices paste the same token and tap **Sync now**. They find the same gist automatically.

Changes merge by newest edit, so you can bookmark on the phone and the PC at the same time.

## Good to know

- Blocking works at domain level, so YouTube's own in-video ads (served from the same domains as the videos) are not removed.
- Streaming services that require protected (DRM) playback depend on what the system web engine allows.
- There is no password manager; use the one you already trust.

## When a site won't open

Open the shield next to the address bar: it lists every domain Hush blocked on that page, and its switch turns blocking off for that site. **Menu → Site log** (Windows) or **Settings → Site log** (Android) shows every page Hush opened, what it upgraded to https or blocked, and the exact error when something failed. Copy or share it to get help. The log stays on the device.

## Keyboard shortcuts (Windows)

`Ctrl+T` new tab · `Ctrl+W` close · `Ctrl+L` address · `Ctrl+D` bookmark · `Ctrl+B` bookmarks · `Ctrl+Shift+B` bookmarks bar · `Ctrl+H` history · `F5` reload · `F11` full screen · `Alt+←/→` back/forward · `Ctrl+Shift+Del` clear data · `Alt+Home` home · `Ctrl+Shift+S` save as PDF · `Ctrl+P` print.

## Build

Pushing to `main` builds both apps in GitHub Actions (`.github/workflows/hush.yml`) and updates the **hush-latest** release.
