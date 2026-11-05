# Pause — five design directions

The break screen is the hero. Each direction is a complete room, not a colour swap: its own type pairing, materials, edge language, navigation rhythm and full-screen rest scene. All five have a Day and a Night palette, and all five are switchable in Settings.

## 1. Stillwater

**A quiet lake before the day starts.**

- **Type:** Instrument Serif (display) + Figtree (UI) + DM Mono (numbers)
- **Day:** warm rice paper, ink green, lake teal, a soft sand accent.
- **Night:** deep lake green, pale eucalyptus, muted gold.
- **Room:** airy, almost edgeless cards; pill controls; thin rings; a horizon that never quite settles.
- **Break:** concentric water rings, a low sun, slow mist and layered wave lines. The countdown sits above the waterline while the copy breathes to the left. Move stretches sit like low stones in a row.
- **Feeling:** space. The interface gets out of the way.

## 2. Sunroom

**Warm light through an old window.**

- **Type:** Fraunces (display, with soft/wonk axes) + Karla (UI) + DM Mono.
- **Day:** butter, clay and olive on cream stock; long, warm shadows.
- **Night:** umber and espresso with a low amber window-light.
- **Room:** arched shapes, rounded cream cards, offset shadows and thick, friendly controls.
- **Break:** a tall glazed arch, a sun disc, dust floating in the light and a sill at the bottom of the frame. The room feels warm enough to stay in.
- **Feeling:** sunlight. A break that feels like standing by a window.

## 3. Fernway

**A field journal left open on the table.**

- **Type:** Newsreader (display, italic) + Manrope (UI) + DM Mono.
- **Day:** mossy paper, pressed-fern green, a berry accent and fine rules.
- **Night:** deep forest with pale lichen and a low rose light.
- **Room:** notebook rules, index tabs, squared corners, annotations and botanical marks.
- **Break:** an arch of original fern fronds, drifting spores and a field-note countdown. The copy is pinned to the left margin like a pressed specimen.
- **Feeling:** curiosity. Rest as observation rather than interruption.

## 4. Nocturne

**A small planetarium for your desk.**

- **Type:** Cormorant Garamond (display) + Sora (UI and numerals).
- **Day:** pale lavender dawn with ink-violet and a thin gold line.
- **Night:** midnight navy, lilac light, gold stars.
- **Room:** softly glowing borders, circular navigation, orbital lines and measured space.
- **Break:** a star chart, slow orbits, a constellation or two and a moon halo behind the timer. A shooting star crosses only once in a while.
- **Feeling:** perspective. The screen recedes and the day gets a little larger.

## 5. Sumi

**Ink, paper and one red seal.**

- **Type:** Bodoni Moda (display) + IBM Plex Sans (UI) + IBM Plex Mono.
- **Day:** warm washi, charcoal ink, vermilion seal.
- **Night:** near-black ink wash with bone paper type and a glowing seal.
- **Room:** asymmetric margins, hairline rules, a vertical red seal and generous negative space.
- **Break:** a hand-drawn ensō circles the countdown; an ink-wash bloom, bamboo branch and stamp sit quietly at the edges. Copy sits left, slightly off-centre.
- **Feeling:** one breath. Stillness with a deliberate mark on it.

## Day / Night / Auto

Every room has both palettes. **Auto** follows the Windows app theme. The mode toggle in Settings and the small sun/moon control in the main header cycle through Auto, Day and Night.

## A note on the shared shell

The main window, reminder layer and break screen vary the same underlying component set. The theme engine sets palette, radius, border weight, labels, and display/UI/numeric fonts from a single source of truth. The visual differences come from material choices, composition and the break scene — not from five duplicated UIs.
