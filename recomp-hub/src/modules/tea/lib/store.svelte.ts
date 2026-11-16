// The Tea module's saved settings: Steep's own localStorage["steep"] (favourites, cup, sort, the
// type filter, the timer-end options, skin and mode), read and written the way Steep does it.
// Nothing is written until you change something. No sync (decision D3): it stays on this device.

import { settings } from '../../../lib/settings.svelte';
import { DEF, loadSteep, MODE_TO_STEEP, STEEP_KEY, steepString, themeSkin, type SteepData } from './steepdata';

function read(): SteepData {
  try {
    return loadSteep(typeof localStorage !== 'undefined' ? localStorage.getItem(STEEP_KEY) : null);
  } catch {
    return loadSteep(null);
  }
}

class TeaStore {
  s: SteepData = $state(read());

  save() {
    try {
      localStorage.setItem(STEEP_KEY, steepString($state.snapshot(this.s) as SteepData));
    } catch {
      /* ignore */
    }
  }

  patch(p: Partial<SteepData>) {
    Object.assign(this.s, p);
    this.save();
  }

  isFav(id: string) {
    return this.s.favs.includes(id);
  }

  /** app.js toggleFav: add to the end, or remove. Returns true when it is now a favourite. */
  toggleFav(id: string): boolean {
    const i = this.s.favs.indexOf(id);
    if (i >= 0) this.s.favs.splice(i, 1);
    else this.s.favs.push(id);
    this.save();
    return this.s.favs.includes(id);
  }

  get filter(): string {
    return typeof this.s.filter === 'string' ? this.s.filter : 'All';
  }
}

export const tea = new TeaStore();
export { DEF };

// Steep's skin and mode follow the hub's Look: picking one of Steep's themes in Settings › Look, or
// changing Day/Night, is written into "steep" too, the way Steep's own Settings would. Only on a
// change, never on start, so data Steep wrote stays exactly as it was until you change something.
let lastTheme = settings.theme;
let lastMode = settings.mode;
$effect.root(() => {
  $effect(() => {
    const theme = settings.theme;
    const mode = settings.mode;
    if (theme === lastTheme && mode === lastMode) return;
    const p: Partial<SteepData> = {};
    const skin = themeSkin(theme);
    if (theme !== lastTheme && skin && skin !== tea.s.skin) p.skin = skin;
    if (mode !== lastMode && MODE_TO_STEEP[mode] && MODE_TO_STEEP[mode] !== tea.s.mode) p.mode = MODE_TO_STEEP[mode];
    lastTheme = theme;
    lastMode = mode;
    if (Object.keys(p).length) tea.patch(p);
  });
});
