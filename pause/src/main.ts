// Bundled fonts only; nothing is loaded from the network.
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/figtree/index.css';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-500.css';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/karla/index.css';
import '@fontsource-variable/newsreader/index.css';
import '@fontsource-variable/newsreader/wght-italic.css';
import '@fontsource-variable/manrope/index.css';
import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource-variable/sora/index.css';
import '@fontsource-variable/bodoni-moda/index.css';
import '@fontsource-variable/ibm-plex-sans/index.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';

import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { initRuntimeLabel, detectView, isTauri } from './lib/bridge';

async function boot() {
  await initRuntimeLabel();
  if (!isTauri()) {
    // The browser build is only used for design review and automated screenshots.
    await import('./lib/demo');
  }
  const route = detectView();
  document.documentElement.dataset.view = route.view;
  const app = mount(App, { target: document.getElementById('app')! });
  return app;
}

const app = boot();
export default app;
