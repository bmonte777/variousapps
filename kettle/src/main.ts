// Bundled fonts (fontsource) — nothing is loaded from the web.
import '@fontsource/anton/400.css';
import '@fontsource-variable/rubik';
import '@fontsource-variable/teko';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import '@fontsource-variable/syne';
import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/chivo';
import '@fontsource-variable/chivo-mono';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

const app = mount(App, { target: document.getElementById('app')! });

export default app;
