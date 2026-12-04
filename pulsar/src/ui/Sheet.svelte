<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props();
</script>

<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
  <div class="sheet-head">
    <h2>{title}</h2>
    <button class="icon-btn" onclick={onclose} aria-label="Close"><Icon name="close" /></button>
  </div>
  <div class="sheet-body">
    {@render children()}
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    z-index: 40;
    animation: fade 0.15s ease-out;
  }
  .sheet {
    position: fixed;
    z-index: 41;
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--line);
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4);
    display: flex;
    flex-direction: column;
    right: 0;
    top: 0;
    bottom: 0;
    width: min(440px, 100vw);
    animation: slide 0.2s ease-out;
  }
  @media (max-width: 700px) {
    .sheet {
      top: auto;
      left: 0;
      width: 100%;
      max-height: 88vh;
      border-radius: var(--radius) var(--radius) 0 0;
      animation: rise 0.2s ease-out;
      padding-bottom: env(safe-area-inset-bottom, 0px);
    }
  }
  .sheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px 10px;
    border-bottom: 1px solid var(--line);
  }
  .sheet-body {
    overflow-y: auto;
    padding: 14px 16px 24px;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @keyframes slide {
    from {
      transform: translateX(30px);
      opacity: 0;
    }
  }
  @keyframes rise {
    from {
      transform: translateY(40px);
      opacity: 0;
    }
  }
</style>
