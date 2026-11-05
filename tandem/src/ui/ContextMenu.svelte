<script lang="ts" module>
  export type MenuItem =
    | { sep: true }
    | { label: string; icon?: string; hint?: string; danger?: boolean; run: () => void; sep?: undefined };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';

  let { x, y, items, onclose }: { x: number; y: number; items: MenuItem[]; onclose: () => void } = $props();
  let el: HTMLDivElement;
  let pos = $state({ x: 0, y: 0 });

  onMount(() => {
    const r = el.getBoundingClientRect();
    pos = {
      x: Math.min(x, window.innerWidth - r.width - 8),
      y: Math.min(y, window.innerHeight - r.height - 8),
    };
    el.querySelector<HTMLButtonElement>('button')?.focus();
    const close = (e: Event) => {
      if (!el.contains(e.target as Node)) onclose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onclose();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const btns = [...el.querySelectorAll<HTMLButtonElement>('button')];
        const i = btns.indexOf(document.activeElement as HTMLButtonElement);
        btns[(i + (e.key === 'ArrowDown' ? 1 : btns.length - 1)) % btns.length]?.focus();
      }
    };
    setTimeout(() => {
      window.addEventListener('pointerdown', close);
      window.addEventListener('contextmenu', close);
    });
    window.addEventListener('keydown', key);
    window.addEventListener('blur', onclose);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('contextmenu', close);
      window.removeEventListener('keydown', key);
      window.removeEventListener('blur', onclose);
    };
  });
</script>

<div class="menu" role="menu" bind:this={el} style:left="{pos.x || x}px" style:top="{pos.y || y}px">
  {#each items as item}
    {#if item.sep}
      <hr />
    {:else}
      <button
        role="menuitem"
        class:danger={item.danger}
        onclick={() => {
          onclose();
          item.run();
        }}
      >
        <span class="i">{#if item.icon}<Icon name={item.icon} size={16} />{/if}</span>
        <span class="l">{item.label}</span>
        {#if item.hint}<span class="h mono">{item.hint}</span>{/if}
      </button>
    {/if}
  {/each}
</div>

<style>
  .menu {
    position: fixed;
    z-index: 200;
    min-width: 220px;
    padding: 5px;
    border-radius: var(--radius);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
  }
  button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 7px 10px;
    border: none;
    border-radius: 6px;
    background: none;
    text-align: left;
    font-size: 13px;
    outline: none;
  }
  button:hover,
  button:focus-visible {
    background: var(--surface-2);
  }
  .i {
    width: 16px;
    color: var(--text-2);
  }
  .l {
    flex: 1;
  }
  .h {
    font-size: 11px;
    color: var(--text-2);
  }
  .danger,
  .danger .i {
    color: var(--danger);
  }
  hr {
    border: none;
    border-top: 1px solid var(--line);
    margin: 4px 6px;
  }
</style>
