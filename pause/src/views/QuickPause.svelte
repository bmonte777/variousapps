<script lang="ts">
  import { settings } from '../lib/settings.svelte';
  import { quickAction } from '../lib/bridge';
  import { themeById } from '../lib/themes';
  import Icon from '../ui/Icon.svelte';
  import Glyph from '../ui/Glyph.svelte';

  const theme = $derived(themeById(settings.theme));

  async function choose(action: 'pause' | 'resume' | 'dismiss', minutes: number | null = null) {
    await quickAction(action, minutes).catch(() => undefined);
  }

  function key(event: KeyboardEvent) {
    if (event.key === '1') choose('pause', 30);
    else if (event.key === '2') choose('pause', 60);
    else if (event.key === '3') choose('pause', null);
    else if (event.key.toLowerCase() === 'r') choose('resume');
    else if (event.key === 'Escape') choose('dismiss');
  }
</script>

<svelte:window onkeydown={key} />

<div class="quick-layer">
  <section class="quick card" aria-label="Pause options">
    <header>
      <span class="brand"><Glyph theme={theme.id} size={28} /> Pause</span>
      <button class="icon-btn" type="button" onclick={() => choose('dismiss')} aria-label="Close">
        <Icon name="close" size={15} />
      </button>
    </header>
    <h1>Take a quiet minute.</h1>
    <p class="sub">Silence reminders for a while, or step back in.</p>
    <div class="options">
      <button type="button" onclick={() => choose('pause', 30)}>
        <span class="time">30<span>min</span></span>
        <span class="label-copy">Pause reminders</span>
        <kbd>1</kbd>
      </button>
      <button type="button" onclick={() => choose('pause', 60)}>
        <span class="time">1<span>hour</span></span>
        <span class="label-copy">Pause reminders</span>
        <kbd>2</kbd>
      </button>
      <button type="button" onclick={() => choose('pause', null)}>
        <span class="time infinity">∞</span>
        <span class="label-copy">Until I resume</span>
        <kbd>3</kbd>
      </button>
    </div>
    <button class="resume" type="button" onclick={() => choose('resume')}>
      <Icon name="play" size={13} />
      Resume reminders
      <kbd>R</kbd>
    </button>
    <p class="shortcut">{settings.hotkey} · anywhere in Windows</p>
  </section>
</div>

<style>
  .quick-layer {
    height: 100vh;
    width: 100vw;
    padding: 14px;
    display: flex;
    align-items: stretch;
    justify-content: center;
    color: var(--text);
  }
  .quick {
    width: 100%;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    background: color-mix(in srgb, var(--surface) 97%, transparent);
    border: var(--border-width) solid var(--line-strong);
    box-shadow: 0 22px 60px color-mix(in srgb, var(--text) 30%, transparent);
    animation: quick-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
    backdrop-filter: blur(20px);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-family: var(--font-display);
    font-size: 21px;
    color: var(--text);
  }
  header :global(.icon-btn) {
    width: 27px;
    height: 27px;
  }
  h1 {
    font-size: 31px;
    line-height: 1.02;
    letter-spacing: -0.03em;
    margin-top: 2px;
  }
  .sub {
    color: var(--muted);
    font-size: 10px;
  }
  .options {
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin-top: 5px;
  }
  .options button {
    display: grid;
    grid-template-columns: 55px 1fr auto;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    padding: 5px 10px;
    border: var(--border-width) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface-2);
    color: var(--text);
    text-align: left;
    transition:
      border-color 160ms ease,
      background 160ms ease;
  }
  .options button:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .time {
    font-family: var(--font-display);
    font-size: 25px;
    line-height: 1;
    letter-spacing: -0.03em;
    display: flex;
    align-items: baseline;
    gap: 3px;
    color: var(--text);
  }
  .time span {
    font-family: var(--font-ui);
    font-size: 8px;
    letter-spacing: 0;
    color: var(--muted);
    text-transform: uppercase;
  }
  .time.infinity {
    font-family: var(--font-num);
    font-size: 25px;
    color: var(--accent-text);
  }
  .label-copy {
    font-size: 10.5px;
    font-weight: 600;
  }
  kbd {
    font-family: var(--font-num);
    font-size: 8px;
    color: var(--faint);
    border: 1px solid var(--line);
    background: var(--surface);
    border-radius: 3px;
    padding: 1px 5px;
  }
  .resume {
    display: inline-flex;
    align-items: center;
    justify-content: flex-start;
    gap: 6px;
    min-height: 31px;
    border: 0;
    border-top: var(--border-width) solid var(--line);
    background: transparent;
    color: var(--muted);
    font-size: 9.5px;
    margin-top: 1px;
    padding: 8px 0 0;
  }
  .resume:hover {
    color: var(--text);
  }
  .resume kbd {
    margin-left: auto;
  }
  .shortcut {
    color: var(--faint);
    font-family: var(--font-num);
    font-size: 7.5px;
    letter-spacing: 0.05em;
    text-align: center;
    margin-top: 1px;
  }
  :global([data-theme='sunroom']) .quick {
    border-radius: 28px 28px 18px 18px;
    box-shadow:
      5px 6px 0 color-mix(in srgb, var(--accent) 11%, transparent),
      0 22px 60px color-mix(in srgb, var(--text) 24%, transparent);
  }
  :global([data-theme='fernway']) .quick {
    border-radius: 4px;
    box-shadow: none;
    border-color: var(--line-strong);
  }
  :global([data-theme='nocturne']) .quick {
    border-radius: 30px;
    background-image: var(--texture);
    background-size: 420px 320px;
  }
  :global([data-theme='sumi']) .quick {
    border-radius: 1px;
    box-shadow: 6px 7px 0 color-mix(in srgb, var(--text) 9%, transparent);
  }
  :global([data-theme='sumi']) .options button {
    border-radius: 1px;
  }
  @keyframes quick-in {
    from {
      opacity: 0;
      transform: translateY(-5px) scale(0.99);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
</style>
