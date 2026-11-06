<script lang="ts">
  import { formatDegrees } from '../lib/calc';
  import { store } from '../lib/store.svelte';

  const rows = $derived(store.table);
  const gap = $derived(store.gap);
</script>

<section class="panel table-panel">
  <div class="panel-head">
    <div>
      <span class="label">Contact sheet</span>
      <h2>Every shutter, 1/1000 → 1/30</h2>
    </div>
    <div class="legend">
      <span class="dot sharp"></span> sharp
      <span class="dot hint"></span> hint
      <span class="dot arc"></span> arc
      <span class="dot disc"></span> disc
    </div>
  </div>

  <div class="table-scroll">
    <table>
      <thead>
        <tr>
          <th scope="col">Shutter</th>
          <th scope="col">Blur angle</th>
          <th scope="col">What you see</th>
          <th scope="col" class="bar-col"><span class="sr">Sweep</span></th>
        </tr>
      </thead>
      <tbody>
        {#each rows as row}
          {@const near = row.shutter.label === store.nearest.label}
          <tr class:near>
            <th scope="row" class="num">
              {row.shutter.label}
              {#if near}<span class="near-tag">nearest</span>{/if}
            </th>
            <td class="num angle">{formatDegrees(row.angle)}</td>
            <td>
              <span class="look tone-{row.look.tone}">{row.look.name}</span>
              <span class="note">{row.look.note}</span>
            </td>
            <td class="bar-col">
              <div class="bar"><span style:width={`${Math.min(100, (row.angle / gap) * 100)}%`} class="fill tone-{row.look.tone}"></span></div>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="foot">
    Angles use <strong class="num">{Math.round(store.rpm).toLocaleString('en-GB')} rpm</strong> and {store.state.blades} blades. Full disc is {formatDegrees(gap)}; the bar shows how much of that gap is swept.
  </p>
</section>

<style>
  .table-panel {
    padding: 15px;
  }
  .panel-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 9px;
  }
  .panel-head h2 {
    margin-top: 2px;
    font-size: 18px;
  }
  .legend {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 9.5px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    white-space: nowrap;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    display: inline-block;
  }
  .dot.sharp,
  .fill.tone-sharp {
    background: var(--muted);
  }
  .dot.hint,
  .fill.tone-hint {
    background: var(--accent2);
  }
  .dot.arc,
  .fill.tone-arc {
    background: var(--accent);
  }
  .dot.disc,
  .fill.tone-near,
  .fill.tone-disc {
    background: var(--text);
  }
  .table-scroll {
    max-height: 430px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12.5px;
  }
  thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--surface2);
    text-align: left;
    font-family: var(--font-ui);
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: var(--label-tracking);
    text-transform: uppercase;
    color: var(--muted);
    padding: 7px 9px;
    border-bottom: 1px solid var(--line-strong);
    white-space: nowrap;
  }
  tbody tr {
    border-bottom: 1px solid color-mix(in srgb, var(--line) 65%, transparent);
  }
  tbody tr:last-child {
    border-bottom: 0;
  }
  tbody tr:nth-child(2n) {
    background: color-mix(in srgb, var(--surface2) 36%, transparent);
  }
  tbody th,
  tbody td {
    padding: 6px 9px;
    text-align: left;
    vertical-align: middle;
  }
  tbody th {
    font-weight: 500;
    white-space: nowrap;
    color: var(--text);
  }
  .angle {
    font-size: 12px;
    white-space: nowrap;
    color: var(--accent-text);
    font-weight: 600;
  }
  .look {
    font-weight: 650;
    white-space: nowrap;
  }
  .look.tone-hint {
    color: var(--accent2);
  }
  .look.tone-arc {
    color: var(--accent-text);
  }
  .look.tone-disc,
  .look.tone-near {
    color: var(--text);
  }
  .note {
    display: block;
    font-size: 10.5px;
    color: var(--muted);
    line-height: 1.2;
    margin-top: 1px;
  }
  .bar-col {
    width: 92px;
  }
  .bar {
    height: 5px;
    width: 100%;
    background: var(--surface3);
    border-radius: 99px;
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: inherit;
  }
  tr.near {
    background: color-mix(in srgb, var(--accent) 14%, var(--surface)) !important;
    outline: 1px solid var(--accent);
    outline-offset: -1px;
  }
  tr.near .angle {
    color: var(--accent-text);
  }
  .near-tag {
    display: inline-block;
    margin-left: 5px;
    padding: 1px 4px;
    border-radius: 3px;
    background: var(--accent);
    color: var(--on-accent);
    font-family: var(--font-ui);
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    vertical-align: 1px;
  }
  .foot {
    margin: 8px 0 0;
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted);
  }
  .foot strong {
    color: var(--text);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  @media (max-width: 560px) {
    .table-panel {
      padding: 12px;
    }
    .legend {
      display: none;
    }
    .table-scroll {
      max-height: none;
    }
    .note {
      display: none;
    }
    .bar-col {
      width: 54px;
    }
    tbody th,
    tbody td,
    thead th {
      padding: 6px 7px;
    }
  }
  :global([data-style='poster']) .table-scroll {
    border-width: 2px;
    border-color: var(--text);
    border-radius: 0;
  }
  :global([data-style='poster']) thead th {
    background: var(--text);
    color: var(--bg);
  }
  :global([data-style='manual']) .table-scroll {
    border-radius: 0;
    border-color: var(--line-strong);
  }
  :global([data-style='rivet']) .table-scroll {
    border-width: 2px;
    border-color: var(--line-strong);
  }
</style>
