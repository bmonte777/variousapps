// Bundled fonts (fontsource) — nothing is loaded from the web.
import '@fontsource-variable/dm-sans';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/chakra-petch/400.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/share-tech-mono/400.css';
import '@fontsource-variable/jost';
import '@fontsource-variable/azeret-mono';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/josefin-sans';
import '@fontsource/cutive-mono/400.css';
import '@fontsource-variable/oxanium';
import '@fontsource-variable/fira-code';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

const app = mount(App, { target: document.getElementById('app')! });

export default app;
