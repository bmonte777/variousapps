<script lang="ts">
  import { daysUntil, dayToDate, fmtDate } from '../../lib/core/dates';
  import { store, type QuotaEntry } from '../../lib/store.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import QuotaEdit from './QuotaEdit.svelte';

  const KIND: Record<QuotaEntry['kind'], string> = { service: 'API', 'github-token': 'Token', domain: 'Domain', hosting: 'Hosting' };

  const list = $derived(
    [...store.liveQuota].sort((a, b) => {
      const da = daysUntil(a.renews);
      const db = daysUntil(b.renews);
      if (da == null && db == null) return a.name.localeCompare(b.name);
      if (da == null) return 1;
      if (db == null) return -1;
      return da - db;
    }),
  );
  const sel = $derived(ui.selQuota === 'new' ? null : store.liveQuota.find((q) => q.id === ui.selQuota) || null);
  const open = $derived(ui.selQuota != null);

  function tone(d: number | null, e: QuotaEntry) {
    if (d == null) return 'none';
    if (d < 0) return 'late';
    if (d <= Math.min(...(e.remindDays.length ? e.remindDays : [7]))) return 'now';
    if (d <= Math.max(30, ...e.remindDays)) return 'soon';
    return 'later';
  }
</script>

<div class="split" class:detail-open={open}>
  <section class="list scroll" aria-label="Quota">
    <div class="pad stack">
      <div class="row">
        <div class="grow">
          <h1>Quota</h1>
          <p class="small muted">API keys, free tiers and renewals. Names and dates only — key values are never stored here.</p>
        </div>
        <button class="btn primary" onclick={() => (ui.selQuota = 'new')}><Icon name="plus" />Add</button>
      </div>
      <ul class="entries">
        {#each list as e (e.id)}
          {@const d = daysUntil(e.renews)}
          {@const t = tone(d, e)}
          <li>
            <button class="ent" class:selected={ui.wide && ui.selQuota === e.id} onclick={() => (ui.selQuota = e.id)}>
              <span class="kind label">{KIND[e.kind]}</span>
              <span class="grow body">
                <span class="nm">{e.name || 'Untitled'}</span>
                <span class="small muted sub">{[e.usedBy, e.plan, e.limits].filter(Boolean).join(' · ') || 'Add the details'}</span>
              </span>
              <span class="when {t}">
                {#if d == null}
                  <span class="small muted">no date</span>
                {:else}
                  <span class="num d">{d < 0 ? `${-d} d late` : d === 0 ? 'today' : `${d} d`}</span>
                  <span class="small num">{fmtDate(dayToDate(e.renews))}</span>
                {/if}
              </span>
            </button>
          </li>
        {:else}
          <li class="empty">Nothing tracked yet.</li>
        {/each}
      </ul>
    </div>
  </section>
  <section class="detail scroll" aria-label="Quota entry">
    {#if open}
      {#key ui.selQuota}
        <QuotaEdit entry={sel} />
      {/key}
    {:else if ui.wide}
      <div class="empty hint"><Icon name="quota" size={52} stroke={1.4} /><p>Pick an entry to edit it, or add a new one.</p></div>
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
  .entries {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .ent {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 64px;
    padding: 10px 12px;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    text-align: left;
  }
  :global([data-theme='shadow']) .ent {
    border: 2px solid var(--line-strong);
    box-shadow: var(--shadow);
  }
  :global([data-theme='tag']) .ent {
    background: var(--card);
    color: var(--card-text);
    clip-path: polygon(12px 0, 100% 0, 100% 100%, 12px 100%, 0 calc(100% - 12px), 0 12px);
  }
  :global([data-theme='plate']) .ent {
    background: var(--card);
    border-color: var(--line-strong);
  }
  .ent.selected {
    outline: 3px solid var(--focus);
  }
  .kind {
    width: 54px;
    flex: none;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .nm {
    font-weight: 700;
  }
  .sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .when {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 1px;
    flex: none;
    padding: 4px 8px;
    border-radius: var(--radius);
  }
  .when .d {
    font-weight: 700;
    font-size: 16px;
  }
  .when.now,
  .when.late {
    background: var(--fail);
    color: #fff;
  }
  .when.soon {
    background: var(--up);
    color: var(--on-sem);
  }
  .hint {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
</style>
