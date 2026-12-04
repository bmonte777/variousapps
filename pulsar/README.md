# Pulsar

One-touch generative synth music for Android and Windows 11. Pick a style, press **Play**, and Pulsar composes and plays an endless track live: drums, bass, pads, arpeggios and a lead melody, all in one key, following real chord progressions and building up and breaking down like a song.

Everything is composed and synthesised on the device — no samples, no AI service, no internet, no account.

## Download

Latest builds: **Releases › Pulsar — latest build** (`pulsar-latest`)

- **Android** (phone and Xiaomi Pad 7): `Pulsar.apk`
- **Windows 11**: `Pulsar-Setup.exe` (or `Pulsar.msi`)

## What's in it

| | |
|---|---|
| **Styles** | Synthwave · Ambient · Techno · Chiptune |
| **Play / New track** | One button to play; *New track* writes a brand-new song (new key, tempo, chords, melody) |
| **Layer pads** | Drums, Bass, Pads, Arp, Lead (names change per style, e.g. *Acid* in Techno) — tap to mute or bring back, like a DJ dropping the beat. *Waiting* means the arrangement has that layer resting for now |
| **Auto-arrange** | On: intro, build, drop, break… the song changes by itself. Off: every layer plays all the time |
| **Knobs** | Energy (busier drums, more movement) · Tone (dark → crisp) · Space (dry → cosmic reverb and echo) · Tempo (±15 %) · Volume |
| **Favourites** | The heart saves the track. Every track comes from a number (its seed), so a favourite replays the exact same song with your knobs and layers |
| **Record** | Records exactly what you hear, knob moves included. MP3 (192 kbps, default) or WAV in Settings. Saved to *Documents › Pulsar* on Android, *Music › Pulsar* on Windows |
| **Sleep timer** | 15 / 30 / 60 / 90 min, with a gentle fade-out. A running recording is saved first |
| **Background play** | Android: keeps playing with the screen off; notification with Play/Pause, New track and Close; lock-screen and headphone buttons; unplugging headphones pauses |
| **Visualizer** | A different one per design |
| **Designs** | Outrun · Modular · Console · Phosphor · Aurora — each with Day and Night (Settings) |
| **Keyboard (Windows)** | Space play/pause · N new track · 1–4 style · F favourite · R record |

## How it works

- `src/lib/engine/composer.ts` — the composer. A seed + a style become an endless song: sections (intro, build, drive, break…), chord progressions, an 8-bar A A′ A B melody, style-specific drum, bass, arp and acid patterns. Pure and deterministic.
- `src/lib/engine/synth.ts` — the instruments, all Web Audio: detuned saw pads, FM bells, a 303-style acid voice with slides, pulse-wave chiptune voices, synthesised drums; reverb, ping-pong echo, sidechain pump, compressor and limiter.
- `src/lib/player.svelte.ts` — schedules notes just ahead of time from a worker clock (keeps going in the background), recording, sleep timer, media notification.
- `android/…/PulsarMediaService.java` — media-playback foreground service, wake lock, media session and notification.

## Checks (run on every build)

- `npm test` — composer: deterministic, every note in key and range, every layer plays, seeds differ.
- `node scripts/screenshots.mjs --audio` — renders every style in a real browser and measures the sound (no silence, no clipping, no NaNs), presses Play and listens, switches style and records an MP3.
- `node scripts/screenshots.mjs` — the above plus screenshots of every design, Day and Night, desktop and phone, into `docs/screenshots`.
