// Bundled fonts (fontsource) — nothing is loaded from the web.
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/manrope';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import Bubble from './ui/Bubble.svelte';
import Overlay from './ui/Overlay.svelte';
import RecBar from './ui/rec/RecBar.svelte';
import RecFrame from './ui/rec/RecFrame.svelte';
import RecClicks from './ui/rec/RecClicks.svelte';
import { windowLabel } from './lib/platform';
import { reloadSettings, settings } from './lib/settings.svelte';
import { refreshTheme } from './lib/ui.svelte';
import { themeById } from './lib/themes';

function themeAll() {
  refreshTheme();
  // The floating button always uses the theme's Night colours so it stands out on any app.
  const n = themeById(settings.theme).night;
  const r = document.documentElement.style;
  r.setProperty('--bubble-bg', n.surface);
  r.setProperty('--bubble-fg', n.text);
  r.setProperty('--bubble-accent', n.accent);
}

themeAll();
window.addEventListener('storage', (e) => {
  if (e.key && e.key.startsWith('framegrab.settings')) {
    reloadSettings();
    themeAll();
  }
});

const label = windowLabel();
const target = document.getElementById('app')!;
let app;
if (label === 'bubble') {
  document.documentElement.classList.add('bubble-window', 'clear-window');
  app = mount(Bubble, { target });
} else if (label === 'recbar' || label === 'recframe' || label === 'recclicks') {
  document.documentElement.classList.add('clear-window');
  app = mount(label === 'recbar' ? RecBar : label === 'recframe' ? RecFrame : RecClicks, { target });
} else if (label.startsWith('overlay')) {
  document.documentElement.classList.add('overlay-window');
  app = mount(Overlay, { target, props: { index: Number(label.slice(7)) || 0 } });
} else {
  app = mount(App, { target });
}

export default app;
