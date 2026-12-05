<script lang="ts">
  import { store, visibleProjects, newProject, removeProject, touch } from '../lib/state.svelte';
  import { session } from '../lib/session.svelte';
  import Icon from './Icon.svelte';
  import type { Project } from '../lib/state.svelte';

  const KIND: Record<string, string> = { subject: 'Subject', area: 'Area', corridor: 'Corridor', pano: 'Panorama' };
  const fmtDate = (d: string) => (d ? new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
  const fmtEdited = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const summary = (p: Project) => (p.subject ? `${p.subject.wallHeight} m walls · ${p.subject.topHeight} m top` : (p.kind ?? 'subject') === 'subject' ? 'No subject yet' : p.shapeLL?.length ? `${p.shapeLL.length} points drawn` : 'Nothing drawn yet');
  function create() { newProject(); session.plan = null; session.features = null; goto('plan'); }

  let { goto }: { goto: (tab: string) => void } = $props();

  function open(id: string) {
    store.currentId = id;
    session.features = null; session.obstacles = null; session.draft = []; session.mode = 'browse';
    goto('plan');
  }
</script>

<div class="page">
  <div class="pagehead"><h2>Projects</h2><button class="primary" onclick={create}><Icon name="plus" size={16} /> New subject</button></div>
  {#if !visibleProjects().length}
    <div class="panel empty">
      <p><b>No projects yet.</b></p>
      <p class="muted">Press <b>New subject</b>, type a name or coordinates, pick the outline and the take-off point.</p>
      <button class="primary" onclick={create}><Icon name="plus" size={16} /> New subject</button>
    </div>
  {:else}
    <div class="tablewrap">
      <table>
        <thead><tr><th class="name">Project</th><th>Kind</th><th>Subject</th><th>Take-off</th><th class="n">Flight day</th><th class="n">Edited</th><th></th></tr></thead>
        <tbody>
          {#each visibleProjects() as p (p.id)}
            <tr class:on={store.currentId === p.id}>
              <td class="name"><input class="title" aria-label="Project name" bind:value={p.title} onchange={() => touch(p)} /></td>
              <td>{KIND[p.kind ?? 'subject']}</td>
              <td class="muted">{summary(p)}</td>
              <td>{#if p.takeoff}<span class="ok"><Icon name="check" size={15} /> set</span>{:else}<span class="muted">not set</span>{/if}</td>
              <td class="n">{fmtDate(p.date)}</td>
              <td class="n muted">{fmtEdited(p.updatedAt)}</td>
              <td class="acts">
                <button class:primary={store.currentId !== p.id} class:on={store.currentId === p.id} onclick={() => open(p.id)}>Open</button>
                <button class="x" title="Delete" aria-label="Delete {p.title}" onclick={() => confirm(`Delete “${p.title}”?`) && removeProject(p)}><Icon name="trash" size={17} /></button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .pagehead { margin-bottom: 14px; }
  .empty { display: grid; justify-items: start; gap: 2px; max-width: 560px; margin-top: 16px; }
  .empty .primary { margin-top: 8px; }
  .name { width: 34%; min-width: 240px; }
  .title { font-weight: 600; border-color: transparent; background: transparent; padding-left: 8px; margin-left: -8px; }
  .title:hover:not(:focus) { border-color: var(--line-strong); }
  tr.on td { background: var(--accent-soft); }
  tr.on:hover td { background: color-mix(in oklab, var(--accent) 17%, var(--panel)); }
  .ok { display: inline-flex; align-items: center; gap: 4px; color: var(--good); font-weight: 560; }
  .acts { white-space: nowrap; text-align: right; width: 1%; }
  .acts > * + * { margin-left: 4px; }
  td { padding-top: 7px; padding-bottom: 7px; }
</style>
