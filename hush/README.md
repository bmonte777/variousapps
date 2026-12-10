# Hush

A quiet web browser for Android and Windows. Fast pages, smooth video, bookmarks that follow you between devices — and none of the accounts, telemetry, ads or trackers.

## What it does

- **Blocks ads and trackers** with the Hagezi Pro list (about 230,000 domains), checked on every request. Update the list any time from Settings. Switch blocking off per site from the shield button.
- **Secure by default:** http links are upgraded to https; if a site has no https you get a clear page with an "open insecure version" button.
- **Cleans links:** tracking codes such as `utm_*`, `fbclid` and `gclid` are removed before a page loads.
- **Private search:** DuckDuckGo by default; Brave, Startpage, Qwant, Google and Bing are one tap away.
- **Video that behaves:** full screen, picture stays smooth, nothing starts playing on its own.
- **Bookmarks:** star a page, search, edit, export (standard bookmarks.html), and sync through your own secret GitHub Gist.
- **Bookmark folders** like other browsers: the bookmarks panel (`Ctrl+B`) and the Android Bookmarks screen show folders that open and close, folders inside folders, and your own order. Right-click (Windows) or long-press (Android) a folder to open all, rename or delete it; type `Travel/Portugal` in a bookmark's folder box to put it in a folder inside a folder. Importing keeps the other browser's full folder structure.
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

## Power features (still private)

- **Leftover ad boxes and cookie banners:** EasyList's element-hiding rules (about 29,000) hide the empty spaces ads leave behind, and cookie banners are answered with "Reject all" / "Only necessary" (OneTrust, Cookiebot, Didomi, Quantcast, Usercentrics and many more, plus wording in English, Portuguese, Spanish, French, German, Italian and Dutch). Each page only gets the rules whose class or id actually appears on it, so pages stay fast. Turn either off in Settings, or for one site from the shield.
- **Private tabs** (menu → New private tab, `Ctrl+Shift+N`): their own cookies and storage, wiped when the last private tab closes; no history, no session, nothing in the site log. On Android this needs a recent Android System WebView; otherwise private tabs keep no history but share cookies.
- **Encrypted sync:** add a passphrase in Settings → Bookmark sync and your bookmarks are sealed (PBKDF2-SHA256 + AES-256-GCM) before they reach GitHub. Use the same passphrase on every device.
- **Fire** (menu, `Ctrl+Shift+Del`): closes every tab and erases history, cookies, cache, site data and the site log. Bookmarks and settings stay. **Forget this site** (shield): deletes one site's cookies, saved data and history.
- **Sleeping tabs:** tabs you haven't looked at for a while are frozen (Windows, default 10 min) or closed and reloaded when opened (Android, default 30 min). Tabs playing sound stay awake. Change it in Settings.
- **Picture-in-picture** (menu, `Ctrl+Shift+P`): the video floats above other windows. If the system can't float it, Hush turns itself into a small always-on-top player (drag it by the handle, Esc to go back). On Android, leaving the app while a video plays full screen keeps it going in a floating window.
- **Reader view** (book button, `F9`): just the article — no menus, ads or sidebars — with text size, serif/sans and Day/Night controls. Print or save the reader view as a PDF for a clean copy.
- **Hide an element** (menu, shield, `Ctrl+Shift+X`): point at anything annoying, choose Hide, and it stays hidden on that site. Show it again from the shield or Settings → Hidden elements.

The element-hiding lists and the reader engine are built into each release; a new build brings fresher lists.

## When a site won't open

Open the shield next to the address bar: it lists every domain Hush blocked on that page, and its switch turns blocking off for that site. **Menu → Site log** (Windows) or **Settings → Site log** (Android) shows every page Hush opened, what it upgraded to https or blocked, and the exact error when something failed. Copy or share it to get help. The log stays on the device.

## Keyboard shortcuts (Windows)

`Ctrl+T` new tab · `Ctrl+W` close · `Ctrl+L` address · `Ctrl+D` bookmark · `Ctrl+B` bookmarks · `Ctrl+Shift+B` bookmarks bar · `Ctrl+H` history · `F5` reload · `F11` full screen · `Alt+←/→` back/forward · `Ctrl+Shift+Del` Fire · `Alt+Home` home · `Ctrl+Shift+S` save as PDF · `Ctrl+P` print · `F9` reader view · `Ctrl+Shift+N` private tab · `Ctrl+Shift+P` picture-in-picture · `Ctrl+Shift+X` hide an element.

## Build

Pushing to `main` builds both apps in GitHub Actions (`.github/workflows/hush.yml`) and updates the **hush-latest** release.
