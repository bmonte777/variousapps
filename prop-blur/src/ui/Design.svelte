<script lang="ts">
  import { THEMES } from '../lib/themes';
  import { ui } from '../lib/ui.svelte';
  import DesignBoard from './DesignBoard.svelte';
</script>

<div class="design">
  <header class="intro">
    <span class="label">Design review · Prop-Blur Calc</span>
    <h1>Five directions,<br />one set of numbers.</h1>
    <p>
      Each direction is a complete visual system — type, materials, edge language and a distinct way of drawing the blur. All five are built as switchable themes, each with Day and Night, and all five are tested in bright-sun mode. Day is left, Night is right.
    </p>
    <div class="legend">
      <span>01 Prop Dial</span><span>02 Airshow</span><span>03 Pilot’s Notes</span><span>04 Radium Gauge</span><span>05 Rivet</span>
    </div>
  </header>

  <div class="boards">
    {#each THEMES as theme, i (theme.id)}
      <DesignBoard {theme} index={i} />
    {/each}
  </div>

  <footer class="outro">
    <p>Every board is rendered with the same component set and the theme’s real fonts. The final screenshots of the working app are in <code>docs/screenshots</code>.</p>
    <button class="btn ghost" onclick={() => ui.go('calc')}>Back to the calculator →</button>
  </footer>
</div>

<style>
  .design {
    min-height: 100%;
    background: #101214;
    color: #e8e8e0;
    padding: 30px 20px 50px;
  }
  .intro {
    max-width: 1560px;
    margin: 0 auto 22px;
  }
  .intro .label {
    color: #ff8a4c;
  }
  .intro h1 {
    font-family: 'Oswald', 'Arial Narrow', sans-serif;
    font-size: clamp(34px, 4.5vw, 64px);
    line-height: 0.95;
    text-transform: uppercase;
    letter-spacing: -0.01em;
    margin: 8px 0 12px;
    color: #f6f1e4;
  }
  .intro p {
    max-width: 78ch;
    font-size: 13.5px;
    line-height: 1.55;
    color: #b9c0c2;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
  }
  .legend span {
    border: 1px solid #34393c;
    color: #c9cfd0;
    padding: 4px 8px;
    border-radius: 3px;
    font-size: 10px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .boards {
    max-width: 1560px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .outro {
    max-width: 1560px;
    margin: 22px auto 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    border-top: 1px solid #2c3134;
    padding-top: 14px;
    flex-wrap: wrap;
  }
  .outro p {
    font-size: 12px;
    color: #a9b0b2;
  }
  .outro code {
    font-family: 'DM Mono', monospace;
    color: #ffb08a;
  }
</style>
