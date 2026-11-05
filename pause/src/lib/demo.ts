// Browser-only demo data. This file is never referenced by the Tauri bundle at runtime:
// it only runs when the front-end is opened directly in a browser for design review.
import { settings, saveSettings } from './settings.svelte';
import { stats, dayKey, emptyDay } from './stats.svelte';
import { THEMES } from './themes';

const params = new URLSearchParams(window.location.search);
const theme = params.get('theme');
if (theme && THEMES.some((item) => item.id === theme)) settings.theme = theme;
const mode = params.get('mode');
if (mode === 'day' || mode === 'night' || mode === 'auto') settings.mode = mode;
if (params.get('strict') === '1') settings.reminders.move.strict = true;
saveSettings(true);

if (params.get('demo') === '1') {
  const now = new Date();
  const taken = [5, 3, 6, 4, 7, 2, 4];
  const skipped = [1, 2, 0, 1, 2, 1, 1];
  const water = [6, 4, 8, 5, 8, 3, 5];
  const focus = [84 * 60, 72 * 60, 96 * 60, 66 * 60, 108 * 60, 54 * 60, 88 * 60];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = dayKey(d.getTime());
    stats.days[key] = {
      ...emptyDay(key),
      taken: taken[6 - i],
      skipped: skipped[6 - i],
      water: water[6 - i],
      longestFocusSec: focus[6 - i],
      snoozed: i % 3,
    };
  }
  // Today should look alive without pretending the current focus streak is already enormous.
  const today = stats.days[dayKey(now.getTime())];
  today!.taken = 3;
  today!.skipped = 0;
  today!.water = 5;
  today!.longestFocusSec = 52 * 60;
  try {
    localStorage.setItem('pause.stats.v1', JSON.stringify(stats));
    localStorage.setItem('pause.settings.v1', JSON.stringify(settings));
  } catch {
    /* preview only */
  }
}
