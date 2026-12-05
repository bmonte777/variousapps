import { mount } from 'svelte';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './app.css';
import App from './App.svelte';
import { isAndroid } from './lib/platform';

/**
 * Android draws the app edge to edge, under the status bar (clock, Wi-Fi) and the gesture bar.
 * Use the WebView's safe-area values when it reports them; otherwise, when the page clearly
 * fills the whole screen, fall back to typical tablet bar heights.
 */
function safeAreas() {
  if (!isAndroid) return;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const envTop = parseFloat(cs.paddingTop) || 0;
  const envBottom = parseFloat(cs.paddingBottom) || 0;
  probe.remove();
  const landscape = innerWidth > innerHeight;
  const screenH = landscape ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
  const fullScreen = screenH - innerHeight < 12;
  const top = envTop > 0 ? envTop : fullScreen ? 30 : 0;
  const bottom = envBottom > 0 ? envBottom : fullScreen ? 18 : 0;
  const root = document.documentElement.style;
  root.setProperty('--safe-top', `${top}px`);
  root.setProperty('--safe-bottom', `${bottom}px`);
}
safeAreas();
addEventListener('resize', safeAreas);

export default mount(App, { target: document.getElementById('app')! });
