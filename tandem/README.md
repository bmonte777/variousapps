# Tandem

Mirror, control and manage files on Android phones and tablets from a Windows 11 PC, over a USB-C cable.

- **Mirror** — the device's screen in a tab of the main window, at scrcpy speed: the phone's own hardware encoder sends H.264 over the cable and the PC's graphics card decodes it (typically 35–70 ms). Several devices at once, each in its own tab.
- **Control** — click to tap, drag to swipe, mouse wheel to scroll, type with the PC keyboard (Portuguese layout and accents work), Ctrl+V pastes the PC clipboard, text copied on the device lands on the PC clipboard. Right click = Back, middle click = Home. Touchscreens and pens work as fingers.
- **Device buttons** — Back, Home, Recents, volume, power, rotate, notifications, quick settings, and turning the device screen off while mirroring continues.
- **Capture** — screenshots (PNG) and screen recordings with sound, saved to Pictures\Tandem and Videos\Tandem.
- **Sound** — the device's audio plays on the PC (Android 11+), optionally on both (Android 13+).
- **Files** — browse internal storage and SD cards; icon or list view with adjustable icon size and photo thumbnails; sort by name, date, size or type, or **arrange icons by dragging** (the order is kept per folder); new folder, rename, move (drag onto a folder), copy, cut/paste, delete; copy to and from the PC with progress and cancel; preview photos and videos; open any file in its Windows app.
- **Drag in from Explorer** — drop files on the file list (copies into that folder or onto a folder icon) or on the mirrored screen (copies to Downloads; an APK is installed).
- **Layouts** — Screen, Files, or Both side by side with a resizable divider; full screen (F11); keep Tandem on top.
- **Logs** — every connection step, device change and error goes to `%LOCALAPPDATA%\pt.brunomonte.tandem\logs\tandem.log`. **Connection report** (Devices page, error screen, Settings → About) copies a full report: USB link, other programs' adb, Windows USB drivers, devices, video decoding support and the latest log lines.
- **Look** — four designs (Bench, Darkroom, Blueprint, Atlas), each with Day and Night, plus Follow Windows. Picked in Settings; the Day/Night switch is in the top bar.

## Install

Download **Tandem-Setup.exe** from the [tandem-latest release](../../releases/tag/tandem-latest) and run it. Everything Tandem needs is inside the installer — no other tools.

## One-time setup on each device

1. Settings → About phone → tap **OS version** seven times (other brands: **Build number**).
2. Settings → Additional settings → Developer options → turn on **USB debugging**. On Xiaomi, Redmi and POCO also turn on **USB debugging (Security settings)** — without it the screen mirrors but clicks and typing are ignored.
3. Plug in the cable and tap **Allow** (tick *Always allow from this computer*).

## How it works

Tandem bundles two parts of the official scrcpy release (version in `scrcpy.version`), downloaded and checksum-verified by `scripts/fetch-engine.mjs` during the build:

- `adb.exe` (+ two DLLs) — the USB link. Tandem talks to it through its socket protocol, so no console windows appear.
- `scrcpy-server` — runs on the device while mirroring, captures the screen and audio with the device's encoders and injects input.

The Windows side (`src-tauri/`, Rust) starts the server, relays its video, audio and control streams to the window over a private local WebSocket, and handles files with adb's sync protocol. The window (`src/`, Svelte) decodes video with WebCodecs, plays audio, maps mouse/keyboard to Android events, and runs the file manager. The wire format is unit-tested against scrcpy's own byte layouts (`src/lib/protocol.test.ts`, `src-tauri/src/*.rs` tests).

## Build

The `Tandem — Windows` GitHub Actions workflow builds and publishes the installers on every push to `tandem/`. For design review, `scripts/fake-device.mjs` streams a test H.264 video in the relay's format and `scripts/screenshots.mjs` captures every screen in a browser.
