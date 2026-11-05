<script lang="ts">
  import type { GhRepo, GhWorkflow } from '../../lib/core/discovery';
  import { ago, fmtDateTime } from '../../lib/core/dates';
  import { catalog } from '../../lib/catalog.svelte';
  import { openExternal } from '../../lib/platform';
  import { repos } from '../../lib/repos.svelte';
  import { shared } from '../../lib/settings.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { BUILD_WORD } from '../../lib/words';
  import Icon from '../Icon.svelte';

  let { repo }: { repo: GhRepo } = $props();

  const data = $derived(repos.runs[repo.full_name]);
  const apps = $derived(catalog.apps.filter((a) => a.repo === repo.full_name));
  const should = $derived(shared.shouldBePrivate.includes(repo.full_name));
  const active = $derived((data?.workflows || []).filter((w) => w.state === 'active'));
  let wfId = $state<number | null>(null);
  const wf = $derived<GhWorkflow | null>(active.find((w) => w.id === wfId) || active.find((w) => apps.some((a) => a.workflowId === w.id)) || active[0] || null);

  $effect(() => {
    repos.loadRuns(repo.full_name);
  });
</script>

<article class="detail-page">
  <header class="head">
    {#if !ui.wide}
      <button class="icon-btn" aria-label="Back to repositories" onclick={() => (ui.selRepo = null)}><Icon name="back" /></button>
    {/if}
    <div class="grow">
      <h1>{repo.name}</h1>
      <div class="small muted">{repo.full_name} · default branch {repo.default_branch} · pushed {ago(repo.pushed_at)}</div>
    </div>
    <button class="btn small" onclick={() => openExternal(repo.html_url)}><Icon name="external" size={18} />GitHub</button>
  </header>

  <section class="panel stack">
    <div class="row">
      <div class="grow">
        <span class="label">Visibility</span>
        <div><b>{repo.private ? 'Private' : 'Public'}</b> <span class="small muted">{repo.private ? '· builds use your included minutes' : '· builds are free'}</span></div>
      </div>
      <button
        class="btn"
        disabled={!!repos.busy[repo.full_name]}
        onclick={() => repos.setVisibility(repo.full_name, repo.private)}
      ><Icon name={repo.private ? 'unlock' : 'lock'} />{repo.private ? 'Make public' : 'Make private'}</button>
    </div>
    <label class="row check">
      <input type="checkbox" checked={should} onchange={(e) => repos.markShouldBePrivate(repo.full_name, (e.currentTarget as HTMLInputElement).checked)} />
      <span>Should be private — warn me when it is left public</span>
    </label>
  </section>

  {#if apps.length}
    <div class="small muted">Apps built here: {apps.map((a) => a.name).join(', ')}</div>
  {/if}

  <section class="panel stack">
    <h2>Run a build now</h2>
    {#if active.length}
      <div class="row wrap">
        <label class="grow field">
          <span class="label">Workflow</span>
          <select value={wf?.id} onchange={(e) => (wfId = Number((e.currentTarget as HTMLSelectElement).value))}>
            {#each active as w (w.id)}<option value={w.id}>{w.name}</option>{/each}
          </select>
        </label>
        <button class="btn primary" style="align-self:flex-end" disabled={!wf || !!repos.busy[repo.full_name]} onclick={() => wf && repos.runNow(repo.full_name, wf, repo.default_branch)}><Icon name="play" />Run build now</button>
      </div>
      <p class="small muted">Starts the workflow on {repo.default_branch}. It works for workflows that allow a manual start.</p>
    {:else if data?.loading}
      <p class="muted">Loading workflows…</p>
    {:else}
      <p class="muted">No active workflows in this repo.</p>
    {/if}
  </section>

  <section class="stack">
    <div class="row">
      <h2 class="grow">Recent runs</h2>
      <button class="icon-btn" aria-label="Reload runs" onclick={() => repos.loadRuns(repo.full_name, true)}><span class:spin={data?.loading}><Icon name="refresh" size={19} /></span></button>
    </div>
    {#if data?.error}<p class="err small">{data.error}</p>{/if}
    <ul class="runs">
      {#each data?.list ?? [] as r (r.id)}
        {@const s = repos.stateOf(r)}
        <li>
          <div class="row top">
            <span class="dot {s}"></span>
            <div class="grow">
              <div class="t">{r.display_title || r.name}</div>
              <div class="small muted num">{r.name} · #{r.run_number} · {BUILD_WORD[s]} · {fmtDateTime(r.created_at)} · {r.event}</div>
            </div>
          </div>
          <div class="row wrap btns">
            {#if s === 'failure' || s === 'cancelled'}
              <button class="btn small" disabled={!!repos.busy[repo.full_name]} onclick={() => repos.rerunFailed(repo.full_name, r)}><Icon name="rerun" size={18} />Re-run failed</button>
            {/if}
            <button class="btn small" onclick={() => openExternal(r.html_url)}><Icon name="log" size={18} />Open the log</button>
          </div>
        </li>
      {:else}
        {#if !data?.loading}<li class="muted">No runs yet.</li>{/if}
      {/each}
    </ul>
  </section>
</article>

<style>
  .detail-page {
    padding: 16px 16px 40px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 900px;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .check {
    min-height: 44px;
    cursor: pointer;
  }
  .check input {
    width: 22px;
    height: 22px;
    accent-color: var(--accent);
  }
  .runs {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .runs li {
    padding: 12px 0;
    border-top: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .row.top {
    align-items: baseline;
  }
  .t {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .btns {
    padding-left: 19px;
    gap: 8px;
  }
  .err {
    color: var(--fail);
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
