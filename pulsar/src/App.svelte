<script lang="ts">
  import Icon from './ui/Icon.svelte';
  import Knob from './ui/Knob.svelte';
  import Pad from './ui/Pad.svelte';
  import Visualizer from './ui/Visualizer.svelte';
  import Sheet from './ui/Sheet.svelte';
  import SettingsPanel from './ui/SettingsPanel.svelte';
  import FavouritesPanel from './ui/FavouritesPanel.svelte';
  import { player } from './lib/player.svelte';
  import { favourites, saveSettings, settings } from './lib/store.svelte';
  import { applyTheme, themeById } from './lib/themes';
  import { LAYERS, STYLES, STYLE_IDS, type Layer } from './lib/engine/styles';
  import { isAndroid, isTauri, shareOrReveal } from './lib/platform';

  let sheet = $state<'settings' | 'favourites' | null>(null);
  let systemDark = $state(typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const night = $derived(settings.mode === 'night' || (settings.mode === 'auto' && systemDark));
  const theme = $derived(themeById(settings.theme));
  const style = $derived(STYLES[player.song.styleId]);

  $effect(() => {
    applyTheme(theme, night);
  });

  $effect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => (systemDark = mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  });

  const ICONS: Record<Layer, string> = { drums: 'drums', bass: 'bass', pads: 'pads', arp: 'arp', lead: 'lead' };

  function energyLabel(v: number) {
    return v < 0.2 ? 'Calm' : v < 0.45 ? 'Steady' : v < 0.7 ? 'Lively' : v < 0.9 ? 'Busy' : 'Peak';
  }
  function brightLabel(v: number) {
    return v < 0.25 ? 'Dark' : v < 0.55 ? 'Warm' : v < 0.8 ? 'Bright' : 'Crisp';
  }
  function spaceLabel(v: number) {
    return v < 0.15 ? 'Dry' : v < 0.4 ? 'Room' : v < 0.65 ? 'Hall' : v < 0.85 ? 'Cathedral' : 'Cosmos';
  }
  function clock(s: number) {
    const m = Math.floor(s / 60);
    const ss = Math.floor(s % 60);
    return `${m}:${String(ss).padStart(2, '0')}`;
  }

  function toggleMode() {
    settings.mode = night ? 'day' : 'night';
    saveSettings();
  }

  const SLEEP = [null, 15, 30, 60, 90] as const;

  function key(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      void player.toggle();
    } else if (k === 'n') void player.newTrack();
    else if (k === 'r') void player.toggleRecording();
    else if (k === 'f') player.toggleFavourite();
    else if (['1', '2', '3', '4'].includes(k)) player.setStyle(STYLE_IDS[Number(k) - 1]);
    else if (k === 'escape') sheet = null;
  }
</script>

<svelte:window onkeydown={key} />

<div class="app">
  <div class="backdrop" aria-hidden="true"></div>
  <header>
    <div class="brand">
      <span class="logo"><Icon name="logo" size={26} /></span>
      <span class="word">Pulsar</span>
    </div>
    <div class="head-actions">
      <button class="icon-btn" onclick={() => (sheet = 'favourites')} title="Favourites" aria-label="Favourites">
        <Icon name="heart" />
        {#if favourites.list.length}<span class="count">{favourites.list.length}</span>{/if}
      </button>
      <button class="icon-btn" onclick={toggleMode} title={night ? 'Switch to Day' : 'Switch to Night'} aria-label="Day or Night">
        <Icon name={night ? 'sun' : 'moon'} />
      </button>
      <button class="icon-btn" onclick={() => (sheet = 'settings')} title="Settings" aria-label="Settings">
        <Icon name="settings" />
      </button>
    </div>
  </header>

  <main>
    <div class="col">
    <section class="stage card">
      <div class="now">
        <div class="titles">
          <div class="track">{player.song.name}</div>
          <div class="meta">{style.label} · {player.song.key} · {player.bpm} BPM</div>
        </div>
        <div class="where">
          <span class="chip">{player.section}</span>
          <span class="bar">Bar {player.bar + 1}</span>
        </div>
      </div>
      <div class="screen">
        <Visualizer analyser={player.analyser} kind={theme.viz} playing={player.playing} themeKey={`${theme.id}-${night}`} />
        {#if !player.playing}
          <button class="screen-hint" onclick={() => player.play()}>
            {player.analyser ? 'Paused — tap to play' : 'Press play — the music writes itself'}
          </button>
        {/if}
      </div>
      <div class="steps" aria-hidden="true">
        {#each Array(16) as _, i (i)}
          <span class="dot" class:beat={i % 4 === 0} class:now={player.playing && player.step === i}></span>
        {/each}
      </div>
    </section>

    <section class="transport card">
      <button class="t-btn" onclick={() => player.newTrack()} title="New track (N)">
        <Icon name="next" size={24} />
        <span>New track</span>
      </button>
      <button class="play" class:on={player.playing} onclick={() => player.toggle()} aria-label={player.playing ? 'Pause' : 'Play'} title="Play / Pause (Space)">
        <Icon name={player.playing ? 'pause' : 'play'} size={38} />
      </button>
      <button class="t-btn" class:active={player.isFav} onclick={() => player.toggleFavourite()} title="Save to favourites (F)">
        <Icon name={player.isFav ? 'heart-fill' : 'heart'} size={24} />
        <span>{player.isFav ? 'Saved' : 'Favourite'}</span>
      </button>
      <button class="t-btn rec" class:recording={player.recSeconds !== null} onclick={() => player.toggleRecording()} disabled={player.saving} title="Record to a file (R)">
        <Icon name={player.recSeconds !== null ? 'stop' : 'rec'} size={24} />
        <span>{player.saving ? 'Saving…' : player.recSeconds !== null ? clock(player.recSeconds) : 'Record'}</span>
      </button>
    </section>
    </div>

    <div class="col">
    <section class="styles">
      {#each STYLE_IDS as id, i (id)}
        <button class="style card" class:active={player.song.styleId === id} onclick={() => player.setStyle(id)} title={`${STYLES[id].label} (${i + 1})`}>
          <Icon name={id} size={28} />
          <span class="s-name">{STYLES[id].label}</span>
          <span class="s-blurb">{STYLES[id].blurb}</span>
        </button>
      {/each}
    </section>

    <section class="pads card">
      <div class="sec-head">
        <h2>Layers</h2>
        <label class="switch" title="When on, the song builds up and breaks down by itself">
          <input type="checkbox" checked={settings.auto} onchange={(e) => player.setAuto(e.currentTarget.checked)} />
          <span class="track-sw"><span class="thumb"></span></span>
          <span>Auto-arrange</span>
        </label>
      </div>
      <div class="pad-grid">
        {#each LAYERS as l (l)}
          <Pad
            label={style.layerNames[l]}
            icon={ICONS[l]}
            on={settings.layers[l]}
            resting={player.resting.includes(l)}
            hit={player.hits[l]}
            onclick={() => player.setLayer(l, !settings.layers[l])}
          />
        {/each}
      </div>
    </section>

    <section class="knobs card">
      <div class="sec-head"><h2>Sound</h2><span class="hint">Drag a knob up or down · double-tap resets</span></div>
      <div class="knob-row">
        <Knob label="Energy" value={settings.macros.energy} display={energyLabel(settings.macros.energy)} reset={0.6} onchange={(v) => player.setMacro('energy', v)} />
        <Knob label="Tone" value={settings.macros.brightness} display={brightLabel(settings.macros.brightness)} reset={0.65} onchange={(v) => player.setMacro('brightness', v)} />
        <Knob label="Space" value={settings.macros.space} display={spaceLabel(settings.macros.space)} reset={0.5} onchange={(v) => player.setMacro('space', v)} />
        <Knob label="Tempo" value={settings.macros.tempo} display={`${player.bpm} BPM`} reset={0.5} onchange={(v) => player.setMacro('tempo', v)} />
        <Knob label="Volume" value={settings.macros.volume} display={`${Math.round(settings.macros.volume * 100)}%`} reset={0.8} onchange={(v) => player.setMacro('volume', v)} />
      </div>
    </section>

    <section class="sleep card">
      <div class="sec-head">
        <h2><Icon name="timer" size={18} /> Sleep timer</h2>
        {#if player.sleepEndsAt}<span class="countdown">fades out in {clock(player.sleepLeft)}</span>{/if}
      </div>
      <div class="chips">
        {#each SLEEP as m (m ?? 0)}
          <button
            class="chip-btn"
            class:active={m === null ? !player.sleepEndsAt : false}
            onclick={() => player.setSleep(m)}
          >{m === null ? 'Off' : `${m} min`}</button>
        {/each}
      </div>
    </section>
    </div>
  </main>

  {#if player.message}
    <div class="toast" role="status">
      <span>{player.message}</span>
      {#if player.lastSaved && player.message.startsWith('Saved to') && (isAndroid || isTauri)}
        <button onclick={() => shareOrReveal(player.lastSaved!, player.lastSaved!.name)}>
          <Icon name={isAndroid ? 'share' : 'folder'} size={18} />
          {isAndroid ? 'Share' : 'Show'}
        </button>
      {/if}
    </div>
  {/if}

  {#if sheet === 'settings'}
    <Sheet title="Settings" onclose={() => (sheet = null)}><SettingsPanel /></Sheet>
  {:else if sheet === 'favourites'}
    <Sheet title="Favourites" onclose={() => (sheet = null)}><FavouritesPanel onplay={() => (sheet = null)} /></Sheet>
  {/if}
</div>
