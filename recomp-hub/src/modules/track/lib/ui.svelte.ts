// Where you are inside Recomp › Track: recording, the list of walks and rides, or one of them.

export type Tab = 'record' | 'activities';

class TrackUI {
  tab: Tab = $state('record');
  /** the saved activity open (null = none) */
  act: string | null = $state(null);

  go(tab: Tab) {
    this.tab = tab;
    this.act = null;
    if (typeof document !== 'undefined') document.querySelector('.content')?.scrollTo?.(0, 0);
  }
  open(id: string) {
    this.tab = 'activities';
    this.act = id;
    if (typeof document !== 'undefined') document.querySelector('.content')?.scrollTo?.(0, 0);
  }
  back(): boolean {
    if (this.act) {
      this.act = null;
      return true;
    }
    if (this.tab !== 'record') {
      this.tab = 'record';
      return true;
    }
    return false;
  }
}

export const ui = new TrackUI();

/** Map look, kept on this device. */
const KEY = 'recomphub.track.prefs';
function load(): { style: 'map' | 'satellite' } {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { style: j.style === 'satellite' ? 'satellite' : 'map' };
  } catch {
    return { style: 'map' };
  }
}
class Prefs {
  style: 'map' | 'satellite' = $state(load().style);
  setStyle(s: 'map' | 'satellite') {
    this.style = s;
    try {
      localStorage.setItem(KEY, JSON.stringify({ style: s }));
    } catch {
      /* ignore */
    }
  }
}
export const prefs = new Prefs();
