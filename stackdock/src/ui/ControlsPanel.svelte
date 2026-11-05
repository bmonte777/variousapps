<script lang="ts">
  import { onMount } from 'svelte';
  import { bridge } from '../lib/bridge.ts';
  import { store } from '../lib/settings.svelte.ts';
  import type { Battery, MonitorBrightness, Volume } from '../lib/types.ts';
  import Glyph from './Glyph.svelte';
  import ThemeToggle from './ThemeToggle.svelte';

  let { open, onready }: { open: boolean; onready: () => void } = $props();

  const c = $derived(store.s.controls);

  let now = $state(new Date());
  let monitors = $state<MonitorBrightness[]>([]);
  let monitorsLoaded = $state(false);
  let volume = $state<Volume>({ available: true, level: 0, muted: false });
  let battery = $state<Battery>({ present: false, percent: 0, charging: false, onAc: true });
  let busyVolume = false;
  let status = $state('');
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const modes = [
    { id: 'internal', label: 'PC screen only', glyph: 'monitor' },
    { id: 'clone', label: 'Duplicate', glyph: 'clone' },
    { id: 'extend', label: 'Extend', glyph: 'extend' },
    { id: 'external', label: 'Second screen only', glyph: 'second' },
  ] as const;

  const shortcuts = [
    { label: 'Display', glyph: 'monitor', uri: 'ms-settings:display' },
    { label: 'Sound', glyph: 'speaker', uri: 'ms-settings:sound' },
    { label: 'Wi-Fi', glyph: 'wifi', uri: 'ms-settings:network-wifi' },
    { label: 'Bluetooth', glyph: 'bluetooth', uri: 'ms-settings:bluetooth' },
    { label: 'Night light', glyph: 'night', uri: 'ms-settings:nightlight' },
    { label: 'Power', glyph: 'battery', uri: 'ms-settings:powersleep' },
    { label: 'Notifications', glyph: 'bell', uri: 'ms-settings:notifications' },
  ];

  const time = $derived(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const date = $derived(now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }));

  function throttle(key: string, fn: () => void, ms = 140) {
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(fn, ms));
  }

  async function readFast() {
    if (c.volume) volume = await bridge.getVolume().catch(() => volume);
    if (c.battery) battery = await bridge.getBattery().catch(() => battery);
  }

  async function readMonitors() {
    if (!c.brightness) return;
    monitors = await bridge.listBrightness().catch(() => []);
    monitorsLoaded = true;
    onready();
  }

  function setBrightness(m: MonitorBrightness, value: number) {
    m.current = value;
    throttle(`b:${m.id}`, () => {
      bridge.setBrightness(m.id, value).then(
        () => (status = ''),
        (e) => (status = String(e)),
      );
    });
  }

  function setVolume(level: number) {
    volume.level = level;
    if (volume.muted && level > 0) {
      volume.muted = false;
      void bridge.setMute(false);
    }
    throttle('vol', () => void bridge.setVolume(level).catch((e) => (status = String(e))));
  }

  async function toggleMute() {
    if (busyVolume) return;
    busyVolume = true;
    volume.muted = !volume.muted;
    await bridge.setMute(volume.muted).catch((e) => (status = String(e)));
    busyVolume = false;
  }

  function setMode(mode: (typeof modes)[number]['id']) {
    bridge.displayMode(mode).then(
      () => (status = ''),
      (e) => (status = String(e)),
    );
    // Windows takes a moment to switch; refresh the monitor list afterwards.
    setTimeout(readMonitors, 3500);
  }

  // Refresh whenever the panel is opened, then keep volume and battery fresh while it is up.
  $effect(() => {
    if (!open) return;
    now = new Date();
    void readFast().then(onready);
    void readMonitors();
    const fast = setInterval(() => void readFast(), 2500);
    const tick = setInterval(() => (now = new Date()), 1000);
    return () => {
      clearInterval(fast);
      clearInterval(tick);
    };
  });

  onMount(onready);

  const pct = (n: number, min = 0, max = 100) => `${((n - min) / Math.max(1, max - min)) * 100}%`;
  const anySection = $derived(c.brightness || c.volume || c.display || c.shortcuts);
</script>

<section class="ctl">
  <header>
    {#if c.clock}
      <div class="clock">
        <b>{time}</b>
        <span>{date}</span>
      </div>
    {:else}
      <h2>Controls</h2>
    {/if}
    {#if c.battery && battery.present}
      <div class="batt" class:low={battery.percent <= 20 && !battery.charging} title={battery.charging ? 'Charging' : battery.onAc ? 'Plugged in' : 'On battery'}>
        <Glyph name={battery.charging ? 'bolt' : 'battery'} size={18} />
        <b>{battery.percent}%</b>
      </div>
    {/if}
  </header>

  <div class="themebar">
    <span>Display mode</span>
    <ThemeToggle />
  </div>

  {#if c.brightness}
    <div class="card">
      <h3><Glyph name="sun" size={16} />Brightness</h3>
      {#if monitors.length}
        {#each monitors as m (m.id)}
          <label class="line">
            <span class="lab" title={m.name}>{m.name}</span>
            <input
              type="range"
              min={m.min}
              max={m.max}
              value={m.current}
              style:--pct={pct(m.current, m.min, m.max)}
              oninput={(e) => setBrightness(m, Number(e.currentTarget.value))}
            />
            <output>{Math.round(((m.current - m.min) / Math.max(1, m.max - m.min)) * 100)}%</output>
          </label>
        {/each}
      {:else}
        <p class="hint">
          {monitorsLoaded
            ? 'No adjustable monitors found. External monitors need DDC/CI switched on in their own menu.'
            : 'Looking for monitors…'}
        </p>
      {/if}
    </div>
  {/if}

  {#if c.volume}
    <div class="card">
      <h3><Glyph name="speaker" size={16} />Volume</h3>
      {#if volume.available}
        <div class="line">
          <button class="icon-btn" title={volume.muted ? 'Unmute' : 'Mute'} onclick={toggleMute}>
            <Glyph name={volume.muted || volume.level === 0 ? 'mute' : 'speaker'} size={18} />
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume.muted ? 0 : volume.level}
            style:--pct={pct(volume.muted ? 0 : volume.level, 0, 1)}
            oninput={(e) => setVolume(Number(e.currentTarget.value))}
          />
          <output>{Math.round((volume.muted ? 0 : volume.level) * 100)}%</output>
        </div>
      {:else}
        <p class="hint">No sound output found.</p>
      {/if}
    </div>
  {/if}

  {#if c.display}
    <div class="card">
      <h3><Glyph name="monitor" size={16} />Display mode</h3>
      <div class="modes">
        {#each modes as m}
          <button class="mode" onclick={() => setMode(m.id)} title={m.label}>
            <Glyph name={m.glyph} size={20} />
            <span>{m.label}</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}

  {#if c.shortcuts}
    <div class="card">
      <h3><Glyph name="gear" size={16} />Windows settings</h3>
      <div class="shortcuts">
        {#each shortcuts as s}
          <button class="sc" onclick={() => bridge.openUrl(s.uri)}>
            <Glyph name={s.glyph} size={17} />{s.label}
          </button>
        {/each}
      </div>
    </div>
  {/if}

  {#if !anySection}
    <p class="hint pad">Everything is switched off. Turn controls on in Settings → Controls.</p>
  {/if}
  {#if status}<p class="err">{status}</p>{/if}
</section>

<style>
  .ctl {
    width: 372px;
    padding: 14px 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-height: 640px;
    overflow-y: auto;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 2px 2px 0;
  }
  h2 {
    margin: 0;
    font-size: 16px;
  }
  .clock b {
    display: block;
    font-size: 32px;
    font-weight: 300;
    letter-spacing: -0.02em;
    line-height: 1.05;
  }
  .clock span {
    font-size: 12.5px;
    color: var(--muted);
  }
  .batt {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 11px;
    border-radius: 20px;
    background: var(--field);
    color: #4cc38a;
  }
  .batt b {
    color: var(--text);
    font-size: 13px;
  }
  .batt.low {
    color: #ff6b6b;
  }
  .themebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 2px;
    font-size: 13px;
    color: var(--muted);
  }
  .card {
    padding: 11px 12px 12px;
    border-radius: 14px;
    background: var(--field);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0 0 6px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .line {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 34px;
  }
  .lab {
    width: 96px;
    flex: none;
    font-size: 12.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  output {
    width: 40px;
    flex: none;
    text-align: right;
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .hint {
    margin: 4px 2px 2px;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--muted);
  }
  .hint.pad {
    padding: 8px;
  }
  .err {
    margin: 0;
    font-size: 12px;
    color: #ff7b7b;
  }
  .modes {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }
  .mode {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 9px 4px 8px;
    border: 1px solid var(--line);
    border-radius: 11px;
    background: var(--bg-2);
    cursor: pointer;
    font-size: 10.5px;
    line-height: 1.2;
    text-align: center;
    color: var(--muted);
  }
  .mode:hover {
    color: var(--text);
    border-color: var(--accent);
  }
  .shortcuts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .sc {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 32px;
    padding: 0 11px;
    border: 1px solid var(--line);
    border-radius: 9px;
    background: var(--bg-2);
    cursor: pointer;
    font-size: 12.5px;
  }
  .sc:hover {
    border-color: var(--accent);
  }
</style>
