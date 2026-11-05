<script lang="ts">
  import type { AppSpec } from '../lib/core/discovery';
  import { fmtDate } from '../lib/core/dates';
  import { catalog } from '../lib/catalog.svelte';
  import { platform } from '../lib/platform';
  import { shared } from '../lib/settings.svelte';
  import { store } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';
  import { cardState, stateWord } from '../lib/words';
  import AppIcon from './AppIcon.svelte';
  import Icon from './Icon.svelte';

  let { app, index, selected = false }: { app: AppSpec; index: number; selected?: boolean } = $props();

  const v = $derived(catalog.verdicts[app.id]);
  const asset = $derived(platform === 'android' ? app.android : app.windows);
  const st = $derived(cardState(v?.state, app.lastRun?.state));
  const word = $derived(stateWord(ui.theme, shared.themeWords, st));
  const pinned = $derived(store.me.pins.includes(app.id));
  const hidden = $derived(store.me.hidden.includes(app.id));
  const job = $derived(catalog.jobs[app.id]);
  const line = $derived.by(() => {
    if (!v) return '';
    if (v.state === 'update') return `${v.installedText} → ${v.latestText}`;
    if (v.state === 'missing') return `latest ${v.latestText}`;
    if (v.state === 'nobuild') return v.latestText;
    return v.installedText;
  });
  const letters = $derived(app.name.toUpperCase().slice(0, 14));
</script>

<button class="card s-{st}" class:selected class:dim={hidden} onclick={() => (ui.selApp = app.id)} aria-label="{app.name}: {word}, {line}">
  <span class="bayno num" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
  <span class="grommet" aria-hidden="true"></span>
  <AppIcon {app} size={44} />
  <span class="txt">
    <span class="nm">
      {#if ui.theme.id === 'flap'}
        {#each [...letters] as ch, i (i)}<b class:sp={ch === ' '}>{ch === ' ' ? ' ' : ch}</b>{/each}
      {:else}
        {app.name}
      {/if}
      {#if pinned}<span class="pin" title="Pinned"><Icon name="pin" size={14} /></span>{/if}
    </span>
    <span class="ver num">{line}</span>
    <span class="meta">
      <span class="dot {app.lastRun?.state ?? 'none'}"></span>
      <span class="num">{asset ? fmtDate(asset.updatedAt) : 'no build'}</span>
      {#if app.private}<span class="lock" title="Private repo"><Icon name="lock" size={13} /></span>{/if}
      {#if ui.theme.id === 'tag' && v?.state === 'current'}<span class="sig">BM</span>{/if}
    </span>
    {#if job && (job.phase === 'download' || job.phase === 'install')}
      <span class="bar" aria-hidden="true"><i style="width:{job.total ? Math.round((job.received / job.total) * 100) : 8}%"></i></span>
    {/if}
  </span>
  <span class="chip s-{st}">{word}</span>
  <i class="rv a"></i><i class="rv b"></i><i class="rv c"></i><i class="rv d"></i>
</button>

<style>
  .card {
    position: relative;
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 12px;
    min-height: 76px;
    padding: 12px 14px;
    text-align: left;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--card-text);
    font-family: var(--font-ui);
  }
  .card.dim {
    opacity: 0.55;
  }
  .txt {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .nm {
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: 17px;
    line-height: 1.15;
    letter-spacing: var(--label-tracking);
    text-transform: var(--label-case);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ver {
    font-size: 13.5px;
    opacity: 0.85;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    opacity: 0.75;
  }
  .lock,
  .pin {
    display: inline-flex;
  }
  .bar {
    margin-top: 4px;
    height: 6px;
  }
  .bayno,
  .grommet,
  .rv,
  .sig {
    display: none;
  }
  .card.selected {
    outline: 3px solid var(--focus);
    outline-offset: 1px;
  }

  /* ---- Shadow Board: painted outline, hard shadow; an update leaves the outline empty ---- */
  :global([data-theme='shadow']) .card {
    border: 2.5px solid var(--line-strong);
    box-shadow: var(--shadow);
  }
  :global([data-theme='shadow']) .card.s-update {
    background:
      repeating-linear-gradient(-45deg, transparent 0 10px, color-mix(in srgb, var(--up) 22%, transparent) 10px 12px),
      var(--card);
  }
  :global([data-theme='shadow']) .card.s-update :global(.ico) {
    opacity: 0.35;
    outline-style: dashed;
    box-shadow: none;
  }

  /* ---- Bay Floor: painted bay lines and stencilled numbers ---- */
  :global([data-theme='bay']) .card {
    grid-template-columns: auto auto 1fr auto;
    border: 0;
    border-top: 3px solid var(--line);
    border-radius: 0;
    background: transparent;
    padding-left: 4px;
    min-height: 82px;
  }
  :global([data-theme='bay']) .bayno {
    display: block;
    width: 46px;
    text-align: center;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 34px;
    line-height: 1;
    opacity: 0.85;
  }
  :global([data-theme='bay']) .nm {
    font-size: 22px;
  }
  :global([data-theme='bay']) .ver {
    font-size: 15px;
    font-weight: 600;
  }
  :global([data-theme='bay']) .card.s-update .chip {
    border: 0;
    border-left: 10px solid transparent;
    border-image: repeating-linear-gradient(-45deg, #17191b 0 4px, var(--up) 4px 8px) 0 0 0 10 / 0 0 0 10px;
  }

  /* ---- Tagged: manila tag with a grommet; chips are rubber-stamped ---- */
  :global([data-theme='tag']) .card {
    grid-template-columns: auto auto 1fr auto;
    border: 0;
    clip-path: polygon(16px 0, 100% 0, 100% 100%, 16px 100%, 0 calc(100% - 16px), 0 16px);
    padding-left: 12px;
    box-shadow: var(--shadow);
  }
  :global([data-theme='tag']) .grommet {
    display: block;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--bg);
    box-shadow:
      0 0 0 3.5px #b7a06a,
      inset 0 1px 2px rgba(0, 0, 0, 0.5);
  }
  :global([data-theme='tag']) .chip {
    border-radius: 0;
    transform: rotate(-4deg);
    font-family: var(--font-display);
    font-size: 12px;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }
  :global([data-theme='tag']) .sig {
    display: inline;
    font-family: var(--font-hand);
    font-size: 18px;
    line-height: 0.8;
    color: #2b4e8c;
    opacity: 1;
  }

  /* ---- Departures: split-flap tiles with the hinge line ---- */
  :global([data-theme='flap']) .card {
    border: 0;
    border-radius: 2px;
    background: linear-gradient(180deg, color-mix(in srgb, var(--card) 92%, #fff) 0 49.5%, color-mix(in srgb, var(--card) 70%, #000) 49.5% 50.5%, var(--card) 50.5%);
    box-shadow: var(--shadow);
  }
  :global([data-theme='flap']) .nm {
    gap: 2px;
    font-family: var(--font-num);
    font-weight: 700;
    font-size: 15px;
    letter-spacing: 0;
  }
  :global([data-theme='flap']) .nm b {
    display: inline-block;
    min-width: 0.95em;
    text-align: center;
    padding: 1px 1px;
    background: color-mix(in srgb, var(--card) 80%, #000);
    box-shadow:
      inset 0 -1px 0 rgba(0, 0, 0, 0.6),
      inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }
  :global([data-mode='day'][data-theme='flap']) .nm b {
    background: #fff;
    box-shadow:
      inset 0 -1px 0 rgba(0, 0, 0, 0.18),
      0 0 0 0.5px rgba(0, 0, 0, 0.12);
  }
  :global([data-theme='flap']) .nm b.sp {
    background: transparent;
    box-shadow: none;
  }
  :global([data-theme='flap']) .ver {
    color: var(--accent-text);
    opacity: 1;
  }
  :global([data-theme='flap']) .chip {
    border-radius: 0;
  }

  /* ---- Data Plate: engraved nameplate with corner rivets ---- */
  :global([data-theme='plate']) .card {
    border: 1px solid var(--line-strong);
    box-shadow: var(--shadow);
    padding: 14px 18px;
  }
  :global([data-theme='plate']) .nm {
    font-size: 13px;
    letter-spacing: 0.08em;
    text-shadow: 0 1px 0 rgba(255, 255, 255, 0.7);
  }
  :global([data-mode='night'][data-theme='plate']) .nm {
    text-shadow: 0 0 7px rgba(255, 214, 140, 0.55);
  }
  :global([data-theme='plate']) .rv {
    display: block;
    position: absolute;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #fff, #8a939a 70%);
  }
  :global([data-mode='night'][data-theme='plate']) .rv {
    background: radial-gradient(circle at 35% 35%, #6d7780, #20272d 75%);
  }
  .rv.a {
    top: 5px;
    left: 5px;
  }
  .rv.b {
    top: 5px;
    right: 5px;
  }
  .rv.c {
    bottom: 5px;
    left: 5px;
  }
  .rv.d {
    bottom: 5px;
    right: 5px;
  }
</style>
