// Bundled fonts (fontsource) — the app never loads anything from the network.
import '@fontsource-variable/orbitron';
import '@fontsource-variable/space-grotesk';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/dm-sans';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/share-tech-mono/latin-400.css';
import '@fontsource-variable/sora';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { settings } from './lib/store.svelte';
import { applyTheme, themeById } from './lib/themes';

applyTheme(themeById(settings.theme), settings.mode === 'night' || (settings.mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches));

if (new URLSearchParams(location.search).has('test')) {
  const w = window as unknown as Record<string, unknown>;
  void import('./lib/engine/offline').then((m) => (w.__pulsarRender = m.renderStats));
  void import('./lib/player.svelte').then((m) => (w.__pulsar = m.player));
}

const app = mount(App, { target: document.getElementById('app')! });

export default app;
