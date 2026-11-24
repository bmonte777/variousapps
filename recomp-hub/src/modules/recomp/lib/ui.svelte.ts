// Where you are inside the Recomp module: the daily log, Track (GPS walks and rides, Android), the
// targets, the 7-day menu, the recipe book, the shopping list, or one section of the plan.

export type View = 'log' | 'track' | 'targets' | 'menu' | 'recipes' | 'shop' | 'plan';

class RecompUI {
  view: View = $state('log');
  /** the plan section open in the Plan screen (null = the list of sections) */
  section: string | null = $state(null);
  /** an anchor inside the open screen to scroll to (a recipe, a session table…) */
  anchor: string | null = $state(null);
  /** the day shown in the log */
  sel: string | null = $state(null);
  private stack: { view: View; section: string | null }[] = [];

  go(view: View, section: string | null = null, anchor: string | null = null) {
    if (view !== this.view || section !== this.section) this.stack.push({ view: this.view, section: this.section });
    this.view = view;
    this.section = section;
    this.anchor = anchor;
    if (!anchor && typeof document !== 'undefined') document.querySelector('.content')?.scrollTo?.(0, 0);
  }

  back(): boolean {
    if (this.view === 'plan' && this.section) {
      this.section = null;
      return true;
    }
    const prev = this.stack.pop();
    if (prev) {
      this.view = prev.view;
      this.section = prev.section;
      this.anchor = null;
      return true;
    }
    if (this.view !== 'log') {
      this.view = 'log';
      return true;
    }
    return false;
  }
}

export const ui = new RecompUI();

/** The dedicated screens that show one plan section. */
export const SCREEN_SECTION: Partial<Record<View, string>> = { targets: 'energy', menu: 'mealplan', recipes: 'recipes', shop: 'pantry' };
export const SECTION_SCREEN: Record<string, View> = { energy: 'targets', mealplan: 'menu', recipes: 'recipes', pantry: 'shop' };
