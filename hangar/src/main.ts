// Bundled fonts (fontsource) — nothing is loaded from the web.
import '@fontsource-variable/archivo';
import '@fontsource/archivo-black/400.css';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/big-shoulders-stencil-display';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/special-elite/400.css';
import '@fontsource-variable/caveat';
import '@fontsource-variable/oswald';
import '@fontsource-variable/overpass-mono';
import '@fontsource/michroma/400.css';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

const app = mount(App, { target: document.getElementById('app')! });

export default app;
