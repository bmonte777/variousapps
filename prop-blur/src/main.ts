// Bundled fonts (fontsource) — the app never loads a font from the network.
import '@fontsource-variable/archivo';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-500.css';
import '@fontsource-variable/big-shoulders-display';
import '@fontsource-variable/space-grotesk';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/spectral/latin-400.css';
import '@fontsource/spectral/latin-600.css';
import '@fontsource/spectral/latin-400-italic.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/rajdhani/latin-500.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/share-tech-mono/latin-400.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/roboto-mono/latin-400.css';
import '@fontsource/roboto-mono/latin-500.css';
import '@fontsource/roboto-mono/latin-600.css';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { applyQueryOverrides } from './lib/ui.svelte';
import { applyTheme, themeById } from './lib/themes';
import { settings } from './lib/settings.svelte';

applyQueryOverrides();
applyTheme(
  themeById(settings.theme),
  settings.mode === 'night' ||
    (settings.mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches),
  settings.sun,
);

const app = mount(App, { target: document.getElementById('app')! });

export default app;
