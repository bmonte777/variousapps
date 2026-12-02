# HDMI Viewer

Full-screen Android viewer for the **DJI RC Pro 2 HDMI output** on a Xiaomi Pad 7 (or any Android 8+ tablet/phone),
so you and others can watch the Mavic 4 Pro feed on a bigger screen.

## Hardware chain

```
RC Pro 2 HDMI port ── HDMI cable ──> HDMI→USB-C capture dongle (UVC) ──> tablet USB-C
```

Android has no HDMI input, so a plain HDMI↔USB-C cable can't bring video in. The capture dongle converts
HDMI into a USB camera stream (UVC), which this app reads directly over USB — no root, no drivers, and it works
even on tablets whose camera system ignores external cameras.

Recommended dongle: HDMI input, USB-C plug, "UVC / driver-free", **1080p60** (MS2130 chip). MS2109 cards work but
are limited to 1080p30.

## Features

- Opens automatically when the dongle is plugged in (tick "Always open" on the first USB prompt)
- Auto picks 1080p MJPEG at the highest rate up to 60 fps; manual **Video mode** list of everything the dongle offers
- **Fit / Fill / Stretch** scaling, **Rotate 180°** (tablet mounted upside down), **Mirror**
- **Lock** for spectators — hides controls and ignores taps/Back; hold the badge 1.5 s to unlock
- Day / Night panels, screen kept on, immersive full screen, landscape
- No storage, microphone or internet permissions

## On the RC Pro 2

DJI Fly › Settings › Transmission › HDMI output: on (clean live view or with flight info).

## Build

GitHub Actions workflow `.github/workflows/hdmi-viewer.yml` builds on every push to `hdmi-viewer/` and replaces
**HDMIViewer.apk** in the `hdmi-viewer-latest` release. Signed with the repo's `ANDROID_KEYSTORE_B64` /
`ANDROID_KEYSTORE_PASSWORD` secrets so each build installs over the last one.

UVC driver: [UVCAndroid](https://github.com/shiyinghan/UVCAndroid) (Apache 2.0).
