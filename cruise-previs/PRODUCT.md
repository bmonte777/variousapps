# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Svelte 5 + three.js, shipped as a Windows 11 app through Tauri and an Android app through Capacitor. Fully offline.)

## Users

One operator: a DJI Mavic 4 Pro pilot (RC Pro 2, Mode 2) who films ships arriving in Lisbon from the Cacilhas quay. They use the app in two situations:

- **Desk planning** on the Windows PC: working out where to fly for the best pictures and exporting the storyboard PDF, animatic and KML before the day.
- **In the field, before flying**, on an Android phone or tablet outdoors at Cacilhas, to rehearse the plan.

Windows desktop is the primary screen; the phone (landscape) must work fully but gets the same design with less room.

## Product Purpose

A 3D pre-visualisation of a two-battery drone shoot of a ship's arrival: it flies the plan and shows what the camera sees, with the exact stick inputs, telemetry, camera settings and safety notes for every phase. Success is arriving at the quay knowing every shot, every stick input and every abort criterion.

## Positioning

Every number comes from one plan file per ship (`tools/generate_shots.py`), the same file that writes the storyboard, and the simulator is checked to reproduce the plan's stick inputs. The camera picture uses the real lens fields of view, shutter, aperture and sun position for the date and time.

## Operating Context

- While the plan plays, the operator watches all four at once: the camera picture (framing), telemetry (height, speed, hull clearance, distances), the stick inputs (rehearsal) and the shot card (purpose, focus/exposure, safety, abort).
- Views: drone cam, chase, map, free orbit; a picture-in-picture of the drone camera when not in drone cam.
- Keyboard-driven on desktop (Space, arrows, [ ], 1–4, + −, F, G, N, L, B, D, P, Esc); touch on Android.
- Outdoors in daylight on the phone, hence the Day/Night display toggle.

## Capabilities and Constraints

- Ships: eight presets (one, Emerald Azzurra, modelled from the operator's own photos), chosen from a drop-down; switching keeps the current phase.
- Phases are typed: preflight, takeoff, transit, reposition, shot (video), stills, return, landing; two flights (A, B).
- Exports: animatic video (one shot or all shots, real time), storyboard PDF (A4, one page per phase), KML.
- Camera look options: graded / D-Log M, motion blur, depth of field, polariser; frame guide 16:9 / 2.39:1; rule-of-thirds grid.
- Deep links (`?ship=&view=&phase=&t=&frame=&theme=&look=&blur=&dof=&pol=&orbit=`) are used by the CI screenshot script.
- Must run on low-end Android GPUs; the 3D view is the main cost.

## Evidence on Hand

- Reference screenshots in `screenshots/`, storyboards in `docs/storyboards/`.
- Emerald Azzurra model and the operator's drone photos (`tools/ships/emerald_azzurra.blend`).

## Product Principles

1. The picture is the product: nothing should hide the camera view that does not earn it.
2. Every number on screen is traceable to the plan file; never show a value the plan does not support.
3. Safety information (hull clearance, altitude ceiling, abort criteria) is always findable and stands out only when it matters.
4. Desk-first, field-ready: the same app must work in the hand outdoors.
