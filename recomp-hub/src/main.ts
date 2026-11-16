// Bundled fonts (fontsource) — nothing is loaded from the web.
// Circadian (the default look): Unbounded for titles, Manrope for text and numbers
import '@fontsource-variable/unbounded';
import '@fontsource-variable/manrope';
// Hub starter look
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/geist-mono';
import '@fontsource-variable/bricolage-grotesque';
// ShiftClock's themes (same weights as shiftclock/src/main.ts)
import '@fontsource-variable/sora';
import '@fontsource-variable/geist';
import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/ibm-plex-sans-condensed/400.css';
import '@fontsource/ibm-plex-sans-condensed/500.css';
import '@fontsource/ibm-plex-sans-condensed/600.css';
import '@fontsource/ibm-plex-sans-condensed/700.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
// Kettle's themes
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
// Recomp's own look (LucidField): Fraunces titles, Syne text, JetBrains Mono numbers
import '@fontsource-variable/fraunces';
import '@fontsource-variable/jetbrains-mono';
// Steep's five skins (latin subsets, as Steep ships them): Shippori Mincho + Zen Kaku Gothic New
// (Chashitsu), IBM Plex Sans + Mono (Assay Lab), Bricolage Grotesque (Liquor, above), Rozha One +
// Karla (Tea Tin), Outfit (Hourglass)
import '@fontsource/shippori-mincho/latin-500.css';
import '@fontsource/shippori-mincho/latin-ext-500.css';
import '@fontsource/shippori-mincho/latin-700.css';
import '@fontsource/shippori-mincho/latin-ext-700.css';
import '@fontsource/zen-kaku-gothic-new/latin-400.css';
import '@fontsource/zen-kaku-gothic-new/latin-ext-400.css';
import '@fontsource/zen-kaku-gothic-new/latin-700.css';
import '@fontsource/zen-kaku-gothic-new/latin-ext-700.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/rozha-one/400.css';
import '@fontsource-variable/karla';
import '@fontsource-variable/outfit';
import './app.css';
import './modules/shiftclock/shiftclock.css';
import './modules/recomp/recomp.css';
import './modules/tea/tea.css';
import './modules/meals/meals.css';
import { mount } from 'svelte';
import App from './App.svelte';

const app = mount(App, { target: document.getElementById('app')! });

export default app;
