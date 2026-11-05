<script lang="ts">
  import { ago, fmtDate, fmtMinutes } from '../../lib/core/dates';
  import { catalog } from '../../lib/catalog.svelte';
  import { repos } from '../../lib/repos.svelte';
  import { shared } from '../../lib/settings.svelte';
  import { auth } from '../../lib/token.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PublicBanner from '../PublicBanner.svelte';
  import RepoDetail from './RepoDetail.svelte';

  $effect(() => {
    if (auth.hasToken && !repos.minutes && !repos.minutesLoading) repos.loadMinutes();
  });

  const sel = $derived(catalog.repos.find((r) => r.full_name === ui.selRepo) || null);
  const appCount = (repo: string) => catalog.apps.filter((a) => a.repo === repo).length;
  const lastRun = (repo: string) => catalog.apps.filter((a) => a.repo === repo && a.lastRun).sort((a, b) => (a.lastRun!.at < b.lastRun!.at ? 1 : -1))[0]?.lastRun;
  const sorted = $derived(
    [...catalog.repos].sort((a, b) => appCount(b.full_name) - appCount(a.full_name) || (a.pushed_at < b.pushed_at ? 1 : -1)),
  );
  const m = $derived(repos.minutes);
  const usedPct = $derived(m ? Math.min(100, Math.round((m.used / Math.max(1, m.included)) * 100)) : 0);
</script>

<div class="split" class:detail-open={!!sel}>
  <section class="list scroll" aria-label="Repositories">
    <div class="pad stack">
      <PublicBanner />

      <section class="panel stack minutes">
        <div class="row">
          <h2 class="grow">Actions minutes</h2>
          <button class="icon-btn" aria-label="Reload minutes" onclick={() => repos.loadMinutes()}><span class:spin={repos.minutesLoading}><Icon name="refresh" size={19} /></span></button>
        </div>
        {#if m && m.ok}
          <div class="row big-nums">
            <div class="grow"><span class="label">Used this month</span><b class="num">{fmtMinutes(m.used)}</b></div>
            <div class="grow"><span class="label">Left</span><b class="num">{fmtMinutes(m.left)}</b></div>
          </div>
          <div class="bar" role="img" aria-label="{usedPct}% of {m.included} included minutes used"><i style="width:{usedPct}%;{usedPct > 85 ? 'background:var(--fail)' : ''}"></i></div>
          <div class="small muted">
            Of {fmtMinutes(m.included)} included · resets {fmtDate(m.resetAt)} · Linux {fmtMinutes(m.raw.linux)}, Windows {fmtMinutes(m.raw.windows)} (counts ×2){m.raw.macos ? `, macOS ${fmtMinutes(m.raw.macos)} (×10)` : ''}{m.cost ? ` · billed $${m.cost.toFixed(2)}` : ''}
          </div>
        {:else if m}
          <p class="small">{m.message}</p>
          <div class="small muted">Resets {fmtDate(m.resetAt)}.</div>
        {:else}
          <p class="small muted">{auth.hasToken ? 'Loading…' : 'Add a GitHub token in Settings to see minutes.'}</p>
        {/if}
      </section>

      <div class="label">Repositories · {catalog.repos.length}</div>
      <ul class="repos">
        {#each sorted as r (r.full_name)}
          {@const lr = lastRun(r.full_name)}
          {@const should = shared.shouldBePrivate.includes(r.full_name)}
          <li class:selected={ui.wide && ui.selRepo === r.full_name} class:alarm={should && !r.private}>
            <button class="open" onclick={() => { ui.selRepo = r.full_name; repos.loadRuns(r.full_name); }}>
              <span class="nm">{r.name}</span>
              <span class="small muted row" style="gap:7px">
                {#if lr}<span class="dot {lr.state}"></span>{/if}
                {appCount(r.full_name) ? `${appCount(r.full_name)} app${appCount(r.full_name) > 1 ? 's' : ''} · ` : ''}pushed {ago(r.pushed_at)}
              </span>
            </button>
            <div class="vis">
              <span class="small vis-word" class:pub={!r.private}>{r.private ? 'Private' : 'Public'}</span>
              <button
                class="switch-hit"
                role="switch"
                aria-checked={!r.private}
                aria-label="{r.name} is {r.private ? 'private' : 'public'}. Switch to {r.private ? 'public' : 'private'}."
                disabled={!!repos.busy[r.full_name]}
                onclick={() => repos.setVisibility(r.full_name, r.private)}><span class="switch" class:on={!r.private}></span></button>
            </div>
          </li>
        {:else}
          <li class="empty">{auth.hasToken ? 'Tap the refresh button at the top to load your repos.' : 'Add a GitHub token in Settings first.'}</li>
        {/each}
      </ul>
    </div>
  </section>
  <section class="detail scroll" aria-label="Repository details">
    {#if sel}
      <RepoDetail repo={sel} />
    {:else if ui.wide}
      <div class="empty hint"><Icon name="builds" size={52} stroke={1.4} /><p>Pick a repository to see its recent builds.</p></div>
    {/if}
  </section>
</div>

<style>
  .split {
    height: 100%;
    display: grid;
    grid-template-columns: 1fr;
    min-height: 0;
  }
  :global(.wide) .split {
    grid-template-columns: var(--list-w) 1fr;
  }
  .list,
  .detail {
    min-height: 0;
    height: 100%;
  }
  .detail {
    display: none;
  }
  :global(.wide) .detail {
    display: block;
    border-left: 1px solid var(--line);
  }
  .split.detail-open .list {
    display: none;
  }
  .split.detail-open .detail {
    display: block;
  }
  :global(.wide) .split.detail-open .list {
    display: block;
  }
  .pad {
    padding: 14px 14px 28px;
  }
  .big-nums b {
    display: block;
    font-size: 24px;
    font-weight: 700;
  }
  .repos {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  :global([data-theme='shadow']) .repos {
    border: 2px solid var(--line-strong);
    box-shadow: var(--shadow);
  }
  .repos li {
    display: flex;
    align-items: center;
    gap: 6px;
    border-top: 1px solid var(--line);
    padding-right: 6px;
  }
  .repos li:first-child {
    border-top: 0;
  }
  .repos li.selected {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .repos li.alarm {
    box-shadow: inset 4px 0 0 var(--fail);
  }
  .open {
    flex: 1;
    min-width: 0;
    min-height: 60px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    padding: 8px 12px;
    background: transparent;
    border: 0;
    text-align: left;
    color: inherit;
  }
  .nm {
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vis {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .vis-word {
    font-family: var(--font-num);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-size: 11px;
    color: var(--muted);
  }
  .vis-word.pub {
    color: var(--accent-text);
  }
  .hint {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  .spin {
    display: inline-flex;
    animation: spin 1.1s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
