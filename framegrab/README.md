# Framegrab

Screenshots without the device buttons, on **Windows 11** and **Android** (phone and Xiaomi Pad 7).

## Capturing

**Windows**
- **Capture an area** in the app, a **click on the tray icon**, or the **floating button** (always on top, drag it anywhere).
- The screen freezes: drag across an area, or click a window to take exactly that window. A magnifier shows the pixels under the pointer. Esc or right-click cancels.
- Also: **This screen**, **All screens** (every monitor stitched together) and a **3 / 5 / 10 s wait** — from the app, the tray menu or the floating button's right-click menu.

**Android**
- Tap **Turn on capturing** once (Android asks to allow screen capture). Framegrab then waits in the background.
- Capture from the **floating button** (tap to capture, drag to move, long-press to open Framegrab), the **Capture / In 5 s** buttons in the notification, or the **Screenshot** Quick Settings tile.
- After a capture Framegrab opens on the frozen screen so you can keep just the part you want.

## Editing
Pen, highlighter, arrow, line, rectangle, ellipse (outline or filled), text (plain or on a label), numbered steps, blur, pixelate, spotlight, crop with 1:1 / 4:3 / 16:9 / 9:16, rotate and flip. Everything can be selected, moved, recoloured and deleted, with undo/redo. Edits are kept beside the capture and never change the original.

## Export
PNG, JPEG, WebP or PDF, at 100 / 75 / 50 / 25 %, with your own file names. Save (Windows: `Pictures\Framegrab` or a folder you choose; Android: `Pictures/Framegrab`, PDFs in `Download/Framegrab`), Save as…, Copy to the clipboard, and Share on Android. Settings can also make every capture save straight away without opening the editor.

## Looks
Four themes, each with Day and Night: Contact Sheet, Marquee, Crop Marks and Lightbox. The sun/moon button switches Day and Night.

## Downloads
Every push builds both versions into the **framegrab-latest** release of this repository: `Framegrab.apk` for Android, `Framegrab-Setup.exe` (or `Framegrab.msi`) for Windows.

Stack: Svelte 5 + Vite + TypeScript, Capacitor (Android, with a native capture service), Tauri 2 (Windows, with xcap for capture).
