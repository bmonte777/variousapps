# Pause

A calm, personal Windows 11 tray companion for long sessions at the PC.

Pause reminds you to look far away, stand up and move, drink water and check your posture. It knows when you are flying MSFS, editing in Lightroom or Affinity Photo, running NINA, or simply away from the desk — and it keeps quiet.

**Windows only.** There is no Android version.

## Download

Download **Pause-Setup.exe** from the [pause-latest release](https://github.com/bmonte777/variousapps/releases/tag/pause-latest). Run it, and Pause starts hidden in the tray. (Pause.msi is available there too.)

Right-click the ring icon in the tray for Pause, Resume, Take a break now, Settings and Quit.

## The four reminders

| Reminder | Default rhythm | Default style |
|---|---|---|
| Eyes | Every 20 min — look 6 m away for 20 s | Corner card |
| Move | Every 50 min — stand and stretch for 2–5 min | Full break screen |
| Water | Every 45 min — one glass toward your daily goal | Gentle toast |
| Posture | Every 30 min — optional alignment check | Corner card |

Every reminder has its own interval, on/off switch and voice: **gentle toast**, **corner card** or **full break** with a countdown. Snooze 5 min, Skip and Done are always available. The move break has an optional **strict** first 30 seconds that cannot be dismissed.

The move break shows five original line drawings with a short stretch sequence:

- Neck — ear toward shoulder, breathe
- Shoulders — roll them back, slowly
- Wrists — gentle circles, both ways
- Back — turn from the ribs
- Hips — shift your weight, settle

## Smart quiet

- **Idle detection** uses Windows' last-input time. Timers freeze while you are away and reset when you return.
- **Locked screen or sleep** pauses everything. A sleep/resume gap is treated as time away, not a pile of missed reminders.
- **Full screen, Direct3D games and presentation mode** use Windows' own notification state. Pause stays silent and holds the reminder until you leave. Busy states and Store-app mode are respected too.
- **Quiet apps** are silent while in front. MSFS 2024 and MSFS 2020 are prefilled; any running app can be added from the picker.
- **Gentle apps** only ever receive a toast, never a full break screen. Lightroom, Affinity Photo and NINA are prefilled.
- **Do Not Disturb / Focus** is respected, using Windows' quiet-time state, the notification registry and the Focus Assist WNF state.

## Small window, small footprint

The main window has Today (breaks taken vs skipped, water glasses and longest stretch without a break), a Week chart and Settings. The tray ring slowly fills toward your next break. Everything is stored locally in the webview — no account, no cloud, no telemetry.

- Start with Windows: on by default, hidden in the tray.
- Single instance.
- Global shortcut: **Ctrl+Alt+P** by default — 30 minutes, 1 hour, or until you resume.
- Custom hotkey recording and per-reminder settings.
- Multi-monitor break screens: one calm full-screen window on every monitor.
- Five switchable themes, each with Day and Night. **Auto** follows Windows.
- All fonts are bundled; nothing is fetched from the web.

## The five rooms

| Theme | Direction |
|---|---|
| Stillwater | Air, water and unhurried space; a lake before the day starts. |
| Sunroom | A sundrenched conservatory; warm paper, clay and long shadows. |
| Fernway | A living herbarium; pressed ferns, fine rules and field-journal calm. |
| Nocturne | A small planetarium; orbital rings, quiet constellations and a moonlit rest. |
| Sumi | Ink, washi paper and one vermilion seal; a hand-drawn ensō around the break. |

Each theme changes the type pairing, surface language, controls and the full break scene. See [docs/DESIGN.md](docs/DESIGN.md) for the direction notes.

## Screenshots

Day and Night captures of every main window and break screen live in [docs/screens](docs/screens).

![Five break-screen directions in the Day palettes](design/directions-day.png)

The five rooms at Night:

![Five break-screen directions in the Night palettes](design/directions-night.png)

All ten main windows together:

![The main window in every theme, Day and Night](design/main-windows.png)

The full design contact sheets are in [design](design).

## Privacy

Pause reads the foreground executable name and window title locally to compare against your two app lists. Nothing is logged, sent or shared. The app lists, statistics and settings live in the local WebView storage on this PC.

## Built with

Svelte 5, Vite, TypeScript, Tauri 2 for Windows 11, and five bundled font families via Fontsource. The Windows side reads `SHQueryUserNotificationState`, `GetLastInputInfo`, the foreground process and the Focus Assist state directly.
