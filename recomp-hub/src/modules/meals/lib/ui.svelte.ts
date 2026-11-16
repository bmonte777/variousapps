// Where you are inside the Meals module: the week (the generator), the library, the Plan v7 recipes,
// your favourites, your own recipes, Discover, the week's shopping list, one recipe, a dish to swap
// into a slot, the Add recipe form, Paste a recipe link, or the photo and nutrition credits. Search, filters and the servings you picked last for each recipe live here
// while the app is open.

import { NO_FILTERS, type Filters } from './library';

export type View = 'week' | 'library' | 'plan' | 'favs' | 'mine' | 'discover' | 'shop' | 'recipe' | 'credits' | 'swap' | 'edit' | 'link';
export type ListView = 'week' | 'library' | 'plan' | 'favs' | 'mine' | 'discover' | 'shop';

class MealsUI {
  view: View = $state('week');
  id: string | null = $state(null);
  query = $state('');
  filters: Filters = $state({ ...NO_FILTERS });
  showFilters = $state(false);
  /** servings picked on a recipe screen (per recipe, until the app closes) */
  servings: Record<string, number> = $state({});
  /** the screen a recipe was opened from */
  from: ListView = $state('week');
  private stack: { view: View; id: string | null }[] = [];

  go(view: View, id: string | null = null) {
    if (view === this.view && id === this.id) return;
    if (view === 'recipe' || view === 'credits' || view === 'swap' || view === 'edit' || view === 'link') this.stack.push({ view: this.view, id: this.id });
    else this.stack = [];
    if (view === 'week' || view === 'library' || view === 'plan' || view === 'favs' || view === 'mine' || view === 'discover' || view === 'shop') this.from = view;
    this.view = view;
    this.id = id;
    if (typeof document !== 'undefined') document.querySelector('.content')?.scrollTo?.(0, 0);
  }
  open(id: string) {
    this.go('recipe', id);
  }
  back(): boolean {
    const prev = this.stack.pop();
    if (prev) {
      this.view = prev.view;
      this.id = prev.id;
      return true;
    }
    if (this.view !== 'week') {
      this.view = 'week';
      this.id = null;
      return true;
    }
    return false;
  }
  reset() {
    this.filters = { ...NO_FILTERS };
  }
  get filtered(): number {
    const f = this.filters;
    return Object.entries(f).filter(([k, v]) => v !== (NO_FILTERS as unknown as Record<string, unknown>)[k]).length;
  }
}

export const ui = new MealsUI();
