<script lang="ts">
  import type { Palette, Theme } from '../lib/themes';

  let { theme, index }: { theme: Theme; index: number } = $props();

  function vars(t: Theme, p: Palette) {
    return [
      `--bg:${p.bg}`,
      `--surface:${p.surface}`,
      `--surface2:${p.surface2}`,
      `--surface3:${p.surface3}`,
      `--text:${p.text}`,
      `--muted:${p.muted}`,
      `--line:${p.line}`,
      `--line-strong:${p.lineStrong}`,
      `--accent:${p.accent}`,
      `--on-accent:${p.onAccent}`,
      `--accent-text:${p.accentText}`,
      `--accent2:${p.accent2}`,
      `--blade:${p.blade}`,
      `--blade-alt:${p.bladeAlt}`,
      `--hub:${p.hub}`,
      `--arc:${p.arc}`,
      `--arc-soft:${p.arcSoft}`,
      `--font-ui:${t.fontUi}`,
      `--font-num:${t.fontNum}`,
      `--font-display:${t.fontDisplay}`,
      `--display-weight:${t.displayWeight}`,
      `--display-stretch:${t.displayStretch || 'normal'}`,
      `--radius:${t.radius}px`,
      `--radius-lg:${t.radiusLg}px`,
      `--border:${t.border}px`,
      `--label-tracking:${t.labelTracking}`,
      `--label-case:${t.labelCase === 'upper' ? 'uppercase' : 'none'}`,
    ].join(';');
  }

  const n = 4;
  const step = 360 / n;
  const arc = 90;
  const cx = 90;
  const cy = 90;
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const pt = (deg: number, r: number) => `${cx + Math.cos(rad(deg)) * r} ${cy + Math.sin(rad(deg)) * r}`;
  const arcPath = `M ${pt(-arc, 64)} A 64 64 0 0 1 ${pt(0, 64)} L ${pt(0, 44)} A 44 44 0 0 0 ${pt(-arc, 44)} Z`;
  const blade = 'M0 -7 C 10 -16 17 -41 10 -68 C 7 -78 -7 -78 -10 -68 C -17 -41 -10 -16 0 -7 Z';
</script>

<article class="board" id={`board-${theme.id}`}>
  <header class="board-head">
    <div class="number">{String(index + 1).padStart(2, '0')}</div>
    <div class="title">
      <h1>{theme.name}</h1>
      <p>{theme.tagline}</p>
    </div>
    <div class="palette">
      <span style:background={theme.day.bg} style:color={theme.day.text}>Aa</span>
      <span style:background={theme.day.accent}></span>
      <span style:background={theme.night.bg} style:color={theme.night.text}>Aa</span>
      <span style:background={theme.night.accent}></span>
    </div>
  </header>

  <div class="pair">
    {#each [['Day', theme.day], ['Night', theme.night]] as entry}
      {@const mode = entry[0] as string}
      {@const p = entry[1] as Palette}
      <section class="pane" data-style={theme.style} style={vars(theme, p)}>
        <div class="pane-label"><span>{mode}</span><span>{theme.name}</span></div>
        <div class="devices">
          <div class="desktop">
            <div class="d-top">
              <span class="brandmark">✱</span>
              <strong>Prop-Blur · Calc</strong>
              <nav><span></span><span></span><span></span></nav>
            </div>
            <div class="d-body">
              <aside class="d-side">
                <div class="micro-label">Aircraft</div>
                <div class="fake-select">Spitfire Mk IX — Merlin <span>⌄</span></div>
                <div class="fake-row">
                  <span class="fake-chip on">Take-off</span>
                  <span class="fake-chip">Cruise</span>
                </div>
                <div class="micro-label">Wanted blur</div>
                <div class="fake-row wrap">
                  <span class="fake-chip">30°</span>
                  <span class="fake-chip on">Full disc</span>
                  <span class="fake-chip">180°</span>
                </div>
                <div class="fake-slider"><span></span></div>
                <div class="micro-label">Lens</div>
                <div class="fake-row">
                  <span class="fake-chip">135</span>
                  <span class="fake-chip on">400</span>
                  <span class="fake-chip">600</span>
                </div>
              </aside>
              <main class="d-main">
                <div class="d-hero">
                  <div>
                    <div class="micro-label">Nearest A7R V setting</div>
                    <div class="big">1/100 <small>s</small></div>
                    <div class="exact">exact 1/95.4 s · 85.9°</div>
                  </div>
                  <div class="ring">
                    <svg viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" stroke-opacity="0.25" stroke-width="6" />
                      <circle cx="50" cy="50" r="41" fill="none" stroke="var(--arc)" stroke-width="6" stroke-dasharray="257" stroke-dashoffset="193" stroke-linecap="butt" />
                      <text x="50" y="48" text-anchor="middle">86°</text>
                      <text x="50" y="61" text-anchor="middle" class="ring-label">SWEEP</text>
                    </svg>
                  </div>
                </div>
                <div class="d-preview">
                  <svg viewBox="0 0 180 180">
                    <path d={arcPath} fill="var(--arc-soft)" />
                    {#each Array(n) as _, i}
                      <g transform={`rotate(${i * step + 18} 90 90)`}>
                        <path d={blade} transform="translate(90 90)" fill="var(--blade)" opacity="0.35" />
                      </g>
                    {/each}
                    {#each Array(n) as _, i}
                      <g transform={`rotate(${i * step + 18} 90 90)`}>
                        <path d={blade} transform="translate(90 90)" fill="var(--blade)" />
                      </g>
                    {/each}
                    <circle cx="90" cy="90" r="10" fill="var(--hub)" />
                    <circle cx="90" cy="90" r="4" fill="var(--surface)" stroke="var(--arc)" stroke-width="2" />
                  </svg>
                </div>
                <div class="d-table">
                  {#each ['1/1000', '1/500', '1/250', '1/125', '1/100', '1/80'] as s, i}
                    <div class:hot={i === 4}><span class="num">{s}</span><span>{[9, 17, 34, 69, 86, 107][i]}°</span><span class="pill">{['sharp', 'hint', 'arc', 'near', 'disc', 'disc'][i]}</span></div>
                  {/each}
                </div>
              </main>
            </div>
          </div>

          <div class="phone">
            <div class="p-top"><strong>Prop-Blur</strong><span>☾</span></div>
            <div class="p-hero">
              <div class="micro-label">Nearest</div>
              <div class="p-big">1/100</div>
              <div class="p-exact">exact 1/95.4 s</div>
            </div>
            <div class="p-preview">
              <svg viewBox="0 0 180 180">
                <path d={arcPath} fill="var(--arc-soft)" />
                {#each Array(n) as _, i}
                  <g transform={`rotate(${i * step + 18} 90 90)`}>
                    <path d={blade} transform="translate(90 90)" fill="var(--blade)" />
                  </g>
                {/each}
                <circle cx="90" cy="90" r="9" fill="var(--hub)" />
              </svg>
            </div>
            <div class="p-row">
              <span class="fake-chip on">Full disc</span>
              <span class="fake-chip">400 mm</span>
            </div>
            <div class="p-bar"><span></span></div>
            <div class="p-bars">
              <span></span><span></span><span></span>
            </div>
          </div>
        </div>
      </section>
    {/each}
  </div>

  <footer class="board-foot">
    <div class="note">
      <span class="micro-label">Type</span>
      <p>{theme.fontDisplay.split(',')[0].replaceAll("'", '')} / {theme.fontUi.split(',')[0].replaceAll("'", '')} / {theme.fontNum.split(',')[0].replaceAll("'", '')}</p>
    </div>
    <div class="note wide">
      <span class="micro-label">Direction</span>
      <p>{theme.blurb}</p>
    </div>
    <div class="note">
      <span class="micro-label">Sun test</span>
      <p>{theme.style === 'gauge' ? 'High-luminance radium on olive; numbers stay legible in shade.' : theme.style === 'manual' ? 'Warm paper and dark ink; the least glare of the five.' : theme.style === 'poster' ? 'Flat ink blocks, no gradients, reads at a distance.' : theme.style === 'dial' ? 'Engraved contrast and one loud index; no fine hairlines.' : 'Bare metal with stencilled numbers; the highest contrast.'}</p>
    </div>
  </footer>
</article>

<style>
  .board {
    width: 1560px;
    background: #17191b;
    color: #f2f0e8;
    padding: 26px 28px 24px;
    font-family: 'Barlow', system-ui, sans-serif;
    border: 1px solid #2e3336;
    border-radius: 10px;
    overflow: hidden;
  }
  .board-head {
    display: flex;
    align-items: flex-end;
    gap: 18px;
    padding-bottom: 16px;
    border-bottom: 1px solid #34393c;
    margin-bottom: 16px;
  }
  .number {
    font-family: 'DM Mono', monospace;
    font-size: 42px;
    line-height: 0.8;
    color: #ff7a2f;
    letter-spacing: -0.06em;
  }
  .title h1 {
    font-family: 'Oswald', 'Arial Narrow', sans-serif;
    font-size: 38px;
    text-transform: uppercase;
    letter-spacing: 0.01em;
    line-height: 0.95;
    margin: 0;
  }
  .title p {
    margin: 5px 0 0;
    color: #a9b0b2;
    font-size: 13px;
  }
  .palette {
    margin-left: auto;
    display: flex;
    gap: 4px;
  }
  .palette span {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    font-family: 'Oswald', sans-serif;
    font-size: 14px;
    border-radius: 3px;
    border: 1px solid #3a4043;
  }
  .palette span:nth-child(2n) {
    width: 16px;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }
  .pane {
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 10px;
    font-family: var(--font-ui);
    position: relative;
    overflow: hidden;
  }
  .pane::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image: var(--texture);
    opacity: 0.5;
    pointer-events: none;
  }
  .pane > * {
    position: relative;
  }
  .pane-label {
    display: flex;
    justify-content: space-between;
    font-size: 9px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--muted);
    padding: 0 2px 7px;
  }
  .devices {
    display: flex;
    gap: 10px;
    align-items: stretch;
  }
  .desktop {
    flex: 1;
    min-width: 0;
    background: var(--surface);
    border: var(--border) solid var(--line);
    border-radius: var(--radius-lg);
    overflow: hidden;
    box-shadow: var(--shadow);
  }
  .d-top {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 7px 9px;
    border-bottom: 1px solid var(--line);
    background: var(--surface2);
    font-size: 10px;
  }
  .d-top strong {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-stretch: var(--display-stretch);
    font-size: 12px;
    letter-spacing: -0.01em;
  }
  .brandmark {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 10px;
  }
  .d-top nav {
    margin-left: auto;
    display: flex;
    gap: 4px;
  }
  .d-top nav span {
    width: 12px;
    height: 4px;
    background: var(--line-strong);
    border-radius: 99px;
  }
  .d-body {
    display: grid;
    grid-template-columns: 132px minmax(0, 1fr);
  }
  .d-side {
    border-right: 1px solid var(--line);
    padding: 8px;
    background: var(--surface);
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .micro-label {
    font-size: 7px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .fake-select {
    border: 1px solid var(--line-strong);
    background: var(--surface2);
    border-radius: var(--radius);
    padding: 4px 5px;
    font-size: 7.5px;
    display: flex;
    justify-content: space-between;
    gap: 4px;
  }
  .fake-row {
    display: flex;
    gap: 3px;
  }
  .fake-row.wrap {
    flex-wrap: wrap;
  }
  .fake-chip {
    border: 1px solid var(--line);
    background: var(--surface2);
    border-radius: var(--radius);
    padding: 3px 5px;
    font-size: 7px;
    white-space: nowrap;
  }
  .fake-chip.on {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }
  .fake-slider {
    height: 4px;
    background: var(--surface3);
    border-radius: 99px;
    position: relative;
    margin: 3px 0;
  }
  .fake-slider span {
    position: absolute;
    left: 54%;
    top: -3px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--accent);
  }
  .d-main {
    padding: 9px;
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
  }
  .d-hero {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: var(--surface2);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 7px 8px;
  }
  .big {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-stretch: var(--display-stretch);
    font-size: 32px;
    line-height: 0.95;
    letter-spacing: -0.03em;
  }
  .big small {
    font-size: 12px;
    color: var(--muted);
  }
  .exact {
    font-family: var(--font-num);
    font-size: 7px;
    color: var(--muted);
  }
  .ring {
    width: 56px;
    height: 56px;
    color: var(--text);
  }
  .ring text {
    font-family: var(--font-num);
    font-size: 15px;
    fill: var(--text);
  }
  .ring .ring-label {
    font-size: 4.5px;
    fill: var(--muted);
    letter-spacing: 0.12em;
  }
  .d-preview {
    height: 112px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    display: grid;
    place-items: center;
    overflow: hidden;
  }
  .d-preview svg {
    width: 118px;
    height: 118px;
  }
  .d-table {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .d-table > div {
    display: grid;
    grid-template-columns: 1fr 34px 42px;
    gap: 4px;
    font-size: 6.5px;
    padding: 2px 5px;
    border-radius: 2px;
    color: var(--muted);
  }
  .d-table > div:nth-child(2n) {
    background: var(--surface2);
  }
  .d-table .hot {
    outline: 1px solid var(--accent);
    color: var(--text);
  }
  .d-table .pill {
    text-align: right;
    text-transform: uppercase;
    font-weight: 700;
    letter-spacing: 0.03em;
  }
  .phone {
    width: 194px;
    flex-shrink: 0;
    background: var(--surface);
    border: var(--border) solid var(--line);
    border-radius: calc(var(--radius-lg) + 8px);
    padding: 9px 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  .p-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 8px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--line);
  }
  .p-top strong {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-stretch: var(--display-stretch);
    font-size: 11px;
  }
  .p-hero {
    background: var(--surface2);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 7px;
  }
  .p-big {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-stretch: var(--display-stretch);
    font-size: 30px;
    line-height: 0.95;
    letter-spacing: -0.03em;
  }
  .p-exact {
    font-family: var(--font-num);
    font-size: 6.5px;
    color: var(--muted);
  }
  .p-preview {
    flex: 1;
    min-height: 104px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface2);
    display: grid;
    place-items: center;
  }
  .p-preview svg {
    width: 122px;
    height: 122px;
  }
  .p-row {
    display: flex;
    gap: 3px;
  }
  .p-bar {
    height: 5px;
    background: var(--surface3);
    border-radius: 99px;
    overflow: hidden;
  }
  .p-bar span {
    display: block;
    width: 72%;
    height: 100%;
    background: var(--accent);
  }
  .p-bars {
    display: flex;
    gap: 3px;
  }
  .p-bars span {
    flex: 1;
    height: 16px;
    border: 1px solid var(--line);
    border-radius: 2px;
    background: var(--surface2);
  }

  /* theme-specific mock materials */
  .pane[data-style='poster'] .desktop,
  .pane[data-style='poster'] .phone {
    border-width: 2px;
    border-color: var(--text);
    border-radius: 0;
    box-shadow: 4px 4px 0 color-mix(in srgb, var(--text) 22%, transparent);
  }
  .pane[data-style='poster'] .d-hero,
  .pane[data-style='poster'] .p-hero {
    border-width: 2px;
    border-color: var(--text);
    border-radius: 0;
  }
  .pane[data-style='poster'] .big,
  .pane[data-style='poster'] .p-big {
    text-transform: uppercase;
  }
  .pane[data-style='manual'] .desktop,
  .pane[data-style='manual'] .phone,
  .pane[data-style='manual'] .d-hero,
  .pane[data-style='manual'] .p-hero {
    border-radius: 0;
  }
  .pane[data-style='manual'] .big,
  .pane[data-style='manual'] .p-big {
    font-style: italic;
  }
  .pane[data-style='gauge'] .desktop,
  .pane[data-style='gauge'] .phone {
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 0 28px rgba(182, 255, 92, 0.05);
  }
  .pane[data-style='gauge'] .big,
  .pane[data-style='gauge'] .p-big {
    color: var(--accent-text);
    text-shadow: 0 0 10px color-mix(in srgb, var(--accent) 25%, transparent);
  }
  .pane[data-style='rivet'] .desktop,
  .pane[data-style='rivet'] .phone {
    border-width: 2px;
    border-color: var(--line-strong);
  }
  .pane[data-style='rivet'] .big,
  .pane[data-style='rivet'] .p-big {
    text-transform: uppercase;
  }

  .board-foot {
    display: flex;
    gap: 24px;
    border-top: 1px solid #34393c;
    margin-top: 16px;
    padding-top: 13px;
  }
  .note {
    flex: 0 0 230px;
  }
  .note.wide {
    flex: 1;
  }
  .note .micro-label {
    color: #7d8588;
    font-size: 8px;
  }
  .note p {
    margin: 3px 0 0;
    font-size: 10.5px;
    line-height: 1.4;
    color: #c3c9ca;
  }
</style>
