<script lang="ts">
  import { db } from '../lib/db.svelte.ts';
  import { searchAirports, type Airport } from '../lib/engine/airports.ts';
  import { place } from '../lib/text.ts';
  import Icon from './Icon.svelte';

  let { value = $bindable(''), label, placeholder = 'ICAO, IATA, city or name', align = 'left', onchange }: { value: string; label: string; placeholder?: string; align?: 'left' | 'right'; onchange?: () => void } = $props();

  let text = $state(value);
  let open = $state(false);
  let active = $state(0);
  $effect(() => {
    // external changes (swap, "fly next leg", clear)
    if (value !== text.toUpperCase() && !open) text = value;
  });

  const match = $derived(db.idx && value ? db.idx.byCode.get(value.toUpperCase()) : undefined);
  const results = $derived(db.idx && open ? searchAirports(db.idx, text, 7) : []);

  function choose(a: Airport) {
    value = a.icao;
    text = a.icao;
    open = false;
    onchange?.();
  }
  function commit() {
    const t = text.trim().toUpperCase();
    value = t;
    text = t;
    onchange?.();
  }
  function key(e: KeyboardEvent) {
    if (!results.length) {
      if (e.key === 'Enter') commit();
      return;
    }
    if (e.key === 'ArrowDown') { active = (active + 1) % results.length; e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = (active - 1 + results.length) % results.length; e.preventDefault(); }
    else if (e.key === 'Enter') { choose(results[active]); e.preventDefault(); }
    else if (e.key === 'Escape') open = false;
  }
</script>

<div class="field ai">
  <span class="label">{label}</span>
  <div class="box">
    <span class="ic"><Icon name="search" size={16} /></span>
    <input
      class="input"
      class:has={!!value}
      {placeholder}
      bind:value={text}
      autocomplete="off"
      autocapitalize="characters"
      spellcheck="false"
      onfocus={() => { open = true; active = 0; }}
      oninput={() => { open = true; active = 0; }}
      onblur={() => setTimeout(() => { if (open) { open = false; commit(); } }, 160)}
      onkeydown={key}
    />
    {#if value}
      <button class="clr" type="button" aria-label="Clear {label}" onclick={() => { value = ''; text = ''; onchange?.(); }}><Icon name="close" size={14} /></button>
    {/if}
    {#if open && results.length}
      <ul class="pop card" class:right={align === 'right'} role="listbox">
        {#each results as a, i (a.icao)}
          <li>
            <button type="button" class:on={i === active} onmousedown={(e) => e.preventDefault()} onclick={() => choose(a)}>
              <span class="num c">{a.icao}</span>
              <span class="grow"><b>{a.name}</b><span class="tiny muted">{place(a)}{a.iata ? ` · ${a.iata}` : ''}</span></span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  {#if value && !open}
    {#if match}
      <span class="tiny muted hint">{match.name} · {place(match)}</span>
    {:else}
      <span class="tiny hint bad">Not in the airport list</span>
    {/if}
  {/if}
</div>

<style>
  .box { position: relative; }
  .ic { position: absolute; left: 11px; top: 13px; color: var(--muted); pointer-events: none; }
  .input { padding-left: 34px; padding-right: 34px; }
  .input.has { font-family: var(--font-num); letter-spacing: .05em; }
  .clr { position: absolute; right: 6px; top: 7px; width: 28px; height: 28px; border: 0; background: transparent; color: var(--muted); display: grid; place-items: center; border-radius: 50%; }
  .pop { position: absolute; z-index: 30; left: 0; width: max(100%, min(330px, 86vw)); top: 46px; margin: 0; padding: 4px; list-style: none; max-height: 320px; overflow: auto; }
  .pop.right { left: auto; right: 0; }
  .pop button { width: 100%; display: flex; gap: 10px; align-items: center; text-align: left; padding: 8px 10px; border: 0; background: transparent; border-radius: var(--radius); }
  .pop button.on, .pop button:hover { background: var(--surface2); }
  .pop .c { font-weight: 700; color: var(--accent2); width: 46px; flex: none; }
  .pop b { display: block; font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pop .tiny { display: block; }
  .hint { padding-left: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bad { color: var(--danger); }
</style>
