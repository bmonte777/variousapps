<script lang="ts">
  import { daysUntil, daysWord, fmtDate, dayToDate } from '../lib/core/dates';
  import { store } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  // Anything inside its longest reminder window, or already lapsed (up to 30 days ago).
  const due = $derived(
    store.liveQuota
      .map((e) => ({ e, d: daysUntil(e.renews) }))
      .filter((x) => x.d != null && x.d >= -30 && x.d <= Math.max(30, ...(x.e.remindDays || [])))
      .sort((a, b) => a.d! - b.d!),
  );
</script>

{#if due.length}
  <section class="due" aria-label="Due soon">
    <div class="head"><Icon name="calendar" size={16} /><span class="label">Due soon</span></div>
    <ul>
      {#each due.slice(0, 4) as x (x.e.id)}
        <li>
          <button
            onclick={() => {
              ui.tab = 'quota';
              ui.selQuota = x.e.id;
            }}
          >
            <span class="nm">{x.e.name}</span>
            <span class="when num" class:late={x.d! < 0} class:soon={x.d! >= 0 && x.d! <= 7}>{x.d! < 0 ? 'lapsed' : x.e.renewKind} {daysWord(x.d)} · {fmtDate(dayToDate(x.e.renews))}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if due.length > 4}<div class="more small">+{due.length - 4} more in Quota</div>{/if}
  </section>
{/if}

<style>
  .due {
    background: var(--due-bg);
    color: var(--due-fg);
    border-radius: var(--radius);
    padding: 8px 10px 6px;
  }
  :global([data-theme='bay']) .due {
    border-radius: 0;
    border: 3px solid var(--line);
  }
  :global([data-theme='tag']) .due {
    border: 1.5px solid var(--due-fg);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 4px 2px;
  }
  .head .label {
    color: inherit;
    opacity: 0.9;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  button {
    width: 100%;
    min-height: 44px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 2px 12px;
    padding: 4px 4px;
    background: transparent;
    border: 0;
    text-align: left;
    color: inherit;
  }
  li + li button {
    border-top: 1px solid color-mix(in srgb, currentColor 22%, transparent);
  }
  .nm {
    font-weight: 700;
  }
  .when {
    font-size: 13px;
    opacity: 0.9;
  }
  .when.soon,
  .when.late {
    font-weight: 700;
    opacity: 1;
  }
  .when.late {
    text-decoration: underline;
  }
  .more {
    padding: 2px 4px 4px;
    opacity: 0.85;
  }
</style>
