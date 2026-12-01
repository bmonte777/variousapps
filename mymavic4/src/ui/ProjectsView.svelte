<script lang="ts">
  import { store, visibleProjects, newProject, removeProject, touch } from '../lib/state.svelte';
  import { session } from '../lib/session.svelte';

  let { goto }: { goto: (tab: string) => void } = $props();

  function open(id: string) {
    store.currentId = id;
    session.features = null; session.obstacles = null; session.draft = []; session.mode = 'browse';
    goto('plan');
  }
</script>

<div class="page">
  <div class="row"><h2 class="grow">Projects</h2><button class="primary" onclick={() => { newProject(); session.plan = null; session.features = null; goto('plan'); }}>New subject</button></div>
  {#if !visibleProjects().length}
    <p class="muted">No projects yet. Press <b>New subject</b>, type a name or coordinates, pick the outline and the take-off point.</p>
  {/if}
  <div class="grid">
    {#each visibleProjects() as p (p.id)}
      <div class="card" class:on={store.currentId === p.id}>
        <input class="title" bind:value={p.title} onchange={() => touch(p)} />
        <div class="muted small">{p.subject ? `${p.subject.wallHeight} m walls · ${p.subject.topHeight} m top` : 'No subject yet'} · {p.takeoff ? 'take-off set' : 'no take-off'} · {p.date}</div>
        <div class="muted small">Edited {new Date(p.updatedAt).toLocaleString()}</div>
        <div class="row"><button class="primary" onclick={() => open(p.id)}>Open</button><button onclick={() => confirm(`Delete “${p.title}”?`) && removeProject(p)}>Delete</button></div>
      </div>
    {/each}
  </div>
</div>

<style>
  .page { position: absolute; inset: 0; padding: 18px 22px; overflow-y: auto; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
  .card { border: 1px solid var(--line); border-radius: 12px; padding: 12px; display: grid; gap: 6px; background: var(--panel); }
  .card.on { outline: 2px solid var(--accent); }
  .title { font-weight: 600; font-size: 16px; }
</style>
