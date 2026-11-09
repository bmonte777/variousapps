# Framegrab

Screenshots and screen recordings without the device buttons, on **Windows 11** and **Android** (phone and Xiaomi Pad 7).

## Capturing

**Windows**
- **Capture an area** in the app, a **click on the tray icon**, or the **floating button** (always on top, drag it anywhere).
- The screen freezes: drag across an area, or click a window to take exactly that window. A magnifier shows the pixels under the pointer. Esc or right-click cancels.
- Also: **This screen**, **All screens** (every monitor stitched together) and a **3 / 5 / 10 s wait** — from the app, the tray menu or the floating button's right-click menu.

**Android**
- Tap **Turn on capturing** once (Android asks to allow screen capture). Framegrab then waits in the background.
- Capture from the **floating button** (tap to capture, drag to move, long-press to open Framegrab), the **Capture / In 5 s** buttons in the notification, or the **Screenshot** Quick Settings tile.
- After a capture Framegrab opens on the frozen screen so you can keep just the part you want.

## Recording video

**Windows**
- Switch the home screen to **Video**, then **Record an area**, **Record a window** or **Record this screen**. The tray menu and the floating button's right-click menu have the same options.
- After a 3, 2, 1 countdown, a small bar next to the area shows the time with **Pause** and **Stop**. The bar and the frame around the area stay out of the video. The tray icon turns red; clicking it, or the floating button, also stops.
- Sound: none, device sound, or device sound plus microphone. Options for 30/60 fps, video size, the mouse pointer and click highlights are in Settings.

**Android**
- With capturing on, record from **Record** in the notification, the **Record screen** Quick Settings tile, or a long-press on the floating button (**Record screen** / **Record an area**). A normal tap still takes a screenshot.
- While recording the floating button turns red with the time; tap it to stop. The notification has Pause and Stop. Android puts anything floating into the recording, so Settings can hide the button while recording.
- Sound needs the microphone permission (asked when you choose a sound option). Some apps keep their own sound out of recordings.

**Video editor**: play and scrub through a strip of frames, trim the start and end, crop (with 1:1 / 4:3 / 16:9 / 9:16), mute, and **Save frame** to turn any moment into a screenshot for the picture editor.

**Video export**: MP4 at the original size, 1080p or 720p, or a GIF at 480/720/960 px and 10/15/24 fps. Windows saves to `Videos\Framegrab` (or your folder), Save as…, or Copy (the file goes on the clipboard). Android saves videos to `Movies/Framegrab`, GIFs to `Pictures/Framegrab`, or shares them.

## Editing
Pen, highlighter, arrow, line, rectangle, ellipse (outline or filled), text (plain or on a label), numbered steps, blur, pixelate, spotlight, crop with 1:1 / 4:3 / 16:9 / 9:16, rotate and flip. Everything can be selected, moved, recoloured and deleted, with undo/redo. Edits are kept beside the capture and never change the original.

## Export
PNG, JPEG, WebP or PDF, at 100 / 75 / 50 / 25 %, with your own file names. Save (Windows: `Pictures\Framegrab` or a folder you choose; Android: `Pictures/Framegrab`, PDFs in `Download/Framegrab`), Save as…, Copy to the clipboard, and Share on Android. Settings can also make every capture save straight away without opening the editor.

## Looks
Four themes, each with Day and Night: Contact Sheet, Marquee, Crop Marks and Lightbox. The sun/moon button switches Day and Night.

## Downloads
Every push builds both versions into the **framegrab-latest** release of this repository: `Framegrab.apk` for Android, `Framegrab-Setup.exe` (or `Framegrab.msi`) for Windows.

Stack: Svelte 5 + Vite + TypeScript, Capacitor (Android, with a native capture and MediaCodec recording service, Media3 for video export), Tauri 2 (Windows, with xcap for screenshots and the bundled FFmpeg for recording and video export).
