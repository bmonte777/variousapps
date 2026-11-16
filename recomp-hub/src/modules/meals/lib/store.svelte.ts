// The Meals module's saved choices on this device (favourites, ratings, sort). Nothing is written
// until you change something. No sync (decision D3).

import { loadPrefs, MEALS_KEY, rate, toggleFav, type MealPrefs } from './prefs';
import type { Sort } from './library';

function read(): MealPrefs {
  try {
    return loadPrefs(typeof localStorage !== 'undefined' ? localStorage.getItem(MEALS_KEY) : null);
  } catch {
    return loadPrefs(null);
  }
}

class MealsStore {
  p: MealPrefs = $state(read());
  private save() {
    try {
      localStorage.setItem(MEALS_KEY, JSON.stringify($state.snapshot(this.p)));
    } catch {
      /* ignore */
    }
  }
  isFav(id: string) {
    return this.p.favs.includes(id);
  }
  toggleFav(id: string): boolean {
    const on = toggleFav(this.p, id);
    this.save();
    return on;
  }
  rating(id: string): number {
    return this.p.ratings[id] ?? 0;
  }
  rate(id: string, stars: number) {
    rate(this.p, id, stars);
    this.save();
  }
  setSort(s: Sort) {
    this.p.sort = s;
    this.save();
  }
}

export const meals = new MealsStore();
