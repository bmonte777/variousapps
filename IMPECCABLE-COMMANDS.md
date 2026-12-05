# Impeccable commands

Type these in Claude Code. `[target]` is optional and is the app, folder, file or screen to work on, e.g. `kettle/` or `pulsar/src/App.svelte`. In this repo, always name the app folder so the command works on the right app.

`/impeccable` with nothing after it shows a menu with the 2–3 commands worth running next, based on the state of the project. It never runs anything by itself.

## Build

| Command | What it does |
|---|---|
| `/impeccable init` | Interviews you and writes `PRODUCT.md` (who the product is for, what it does, house rules). Done for this repo. `teach` is another name for it. |
| `/impeccable shape [feature]` | Plans the UX and UI of a feature or screen with you before any code is written. |
| `/impeccable document` | Reads an existing app's code and writes `DESIGN.md`, a record of its colours, type, spacing and components. |
| `/impeccable extract [target]` | Pulls repeated styles and components out into reusable tokens and components. |
| `/impeccable craft [feature]` | Old name for a plain build request. Just describe what you want built instead. |

To build something new, you don't need a command: ask for it in plain words ("make a settings screen for Kettle") and Impeccable handles it.

## Evaluate

| Command | What it does |
|---|---|
| `/impeccable critique [target]` | Design review with scores: hierarchy, clarity, consistency, usability, and a prioritised list of problems. |
| `/impeccable audit [target]` | Technical checks: accessibility, contrast, performance, behaviour at different screen sizes. |

## Refine

| Command | What it does |
|---|---|
| `/impeccable polish [target]` | Final quality pass before shipping: alignment, spacing, states, small inconsistencies. Uses the last critique as its to-do list. |
| `/impeccable bolder [target]` | Makes a safe or bland design stronger and more distinctive. |
| `/impeccable quieter [target]` | Tones down a design that is loud, busy or tiring to look at. |
| `/impeccable distill [target]` | Strips a screen down to what it actually needs. |
| `/impeccable harden [target]` | Makes it production-ready: error states, empty states, long text, translations, edge cases. |
| `/impeccable onboard [target]` | Designs first-run screens, empty states and getting-started flows. |

## Enhance

| Command | What it does |
|---|---|
| `/impeccable animate [target]` | Adds purposeful motion and transitions. |
| `/impeccable colorize [target]` | Adds deliberate colour to a grey or flat interface. |
| `/impeccable typeset [target]` | Improves fonts, type sizes and text hierarchy. |
| `/impeccable layout [target]` | Fixes spacing, rhythm, alignment and visual hierarchy. |
| `/impeccable delight [target]` | Adds personality and memorable small touches. |
| `/impeccable overdrive [target]` | Pushes the design past conventional limits. |

## Fix

| Command | What it does |
|---|---|
| `/impeccable clarify [target]` | Rewrites labels, button text, help text and error messages to be clearer. |
| `/impeccable adapt [target]` | Adapts a screen for other devices and sizes (phone, Xiaomi Pad 7, desktop window). |
| `/impeccable optimize [target]` | Finds and fixes UI performance problems: slow rendering, jank, heavy assets. |

## Iterate in the browser (web apps only)

| Command | What it does |
|---|---|
| `/impeccable live` | Opens the app in a browser where you pick elements and get alternative designs to choose from. Needs the app's dev server running. |
| `/impeccable generate [n] [action] [element]` | Makes `n` variants of one named element to choose from in the browser, e.g. `/impeccable generate 3 versions of the timer card`. |

## Maintenance

| Command | What it does |
|---|---|
| `/impeccable doctor` | Checks Impeccable's own files (`PRODUCT.md`, `DESIGN.md`, config, hook) for anything out of date and repairs what it safely can. |
| `/impeccable foundations` | Checklist of basics every project needs (no secrets in the repo, icons, contrast, CI and more), with the next item to fix. |
| `/impeccable foundations <id>` | Fixes that one item from the checklist. |
| `/impeccable pin <command>` | Creates a shortcut, so `/polish` works instead of `/impeccable polish`. |
| `/impeccable unpin <command>` | Removes that shortcut. |

## Design hook

The hook checks your web UI files for design problems automatically each time they are edited.

| Command | What it does |
|---|---|
| `/impeccable hooks status` | Shows whether the hook is on and what it ignores. Plain `/impeccable hooks` does the same. |
| `/impeccable hooks on` | Turns the hook on for this project. |
| `/impeccable hooks off` | Turns it off. |
| `/impeccable hooks ignore-rule <id>` | Silences one rule across the whole project. |
| `/impeccable hooks ignore-file <glob>` | Silences every rule for matching files. |
| `/impeccable hooks ignore-value <id> <value>` | Silences one rule for one specific value, e.g. a font you chose on purpose. |
| `/impeccable hooks reset` | Removes the hook and all its settings. |

## Notes

- `live`, `generate` and the hook only work on web UI, so not on HDMI Viewer, PDF Viewer or MediaPlayer.
- To stop sharing anonymous usage data, tell Claude "turn off Impeccable telemetry".

Full docs: https://impeccable.style/docs/
