<script lang="ts">
  import Icon from './Icon.svelte';
  import { favourites, removeFavourite, renameFavourite } from '../lib/store.svelte';
  import { STYLES } from '../lib/engine/styles';
  import { player } from '../lib/player.svelte';

  let { onplay }: { onplay: () => void } = $props();
  let editing = $state<string | null>(null);
  let confirmDelete = $state<string | null>(null);

  const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
</script>

{#if favourites.list.length === 0}
  <div class="empty">
    <Icon name="heart" size={40} />
    <p>Tap the heart while a track plays to keep it here.</p>
    <p class="sub">A favourite replays the exact same song, with the knobs and layers as you had them.</p>
  </div>
{:else}
  <ul>
    {#each favourites.list as f (f.id)}
      {@const current = player.song.seed === f.seed && player.song.styleId === f.style}
      <li class:current>
        <button
          class="play"
          aria-label={`Play ${f.name}`}
          onclick={() => {
            if (current && player.playing) return void player.pause();
            if (current) return void player.play();
            player.playFavourite(f);
            onplay();
          }}
        >
          <Icon name={current && player.playing ? 'pause' : 'play'} size={20} />
        </button>
        <div class="info">
          {#if editing === f.id}
            <input
              value={f.name}
              onkeydown={(e) => {
                if (e.key === 'Enter') {
                  renameFavourite(f.id, e.currentTarget.value);
                  editing = null;
                } else if (e.key === 'Escape') editing = null;
              }}
              onblur={(e) => {
                renameFavourite(f.id, e.currentTarget.value);
                editing = null;
              }}
            />
          {:else}
            <span class="name">{f.name}</span>
          {/if}
          <span class="meta">{STYLES[f.style].label} · saved {date(f.savedAt)}</span>
        </div>
        <button class="icon-btn" aria-label="Rename" onclick={() => (editing = f.id)}><Icon name="edit" size={18} /></button>
        <button
          class="icon-btn"
          class:danger={confirmDelete === f.id}
          aria-label="Delete"
          title={confirmDelete === f.id ? 'Tap again to delete' : 'Delete'}
          onclick={() => {
            if (confirmDelete === f.id) {
              removeFavourite(f.id);
              confirmDelete = null;
            } else {
              confirmDelete = f.id;
              setTimeout(() => (confirmDelete = null), 3000);
            }
          }}><Icon name="trash" size={18} /></button
        >
      </li>
    {/each}
  </ul>
{/if}

<style>
  .empty {
    text-align: center;
    padding: 30px 10px;
    color: var(--muted);
  }
  .empty p {
    color: var(--text);
    margin: 12px 0 4px;
  }
  .empty .sub {
    color: var(--muted);
    font-size: 13px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 6px 8px 8px;
    border-radius: 12px;
    background: var(--surface);
    border: 1px solid var(--line);
  }
  li.current {
    border-color: var(--accent);
  }
  .play {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 0;
    background: var(--accent);
    color: var(--on-accent);
    display: grid;
    place-items: center;
  }
  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: 16px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .meta {
    font-size: 12px;
    color: var(--muted);
  }
  input {
    font-size: 16px;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid var(--accent);
    background: var(--bg);
  }
  .danger {
    color: #fff;
    background: #d4332a;
  }
</style>
