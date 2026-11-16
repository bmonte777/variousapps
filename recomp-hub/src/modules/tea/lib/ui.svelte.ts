// Where you are inside the Tea module: the list of teas, one tea, the timer, the settings or the
// photo credits. The search text lives here for as long as the app is open (as in Steep).

export type View = 'list' | 'detail' | 'timer' | 'settings' | 'credits';

class TeaUI {
  view: View = $state('list');
  id: string | null = $state(null);
  query = $state('');
  private stack: { view: View; id: string | null }[] = [];

  go(view: View, id: string | null = null) {
    if (view === this.view && id === this.id) return;
    // the chips (list, timer, settings) start a fresh trail; a tea or the credits stack on top
    if (view === 'detail' || view === 'credits') this.stack.push({ view: this.view, id: this.id });
    else this.stack = [];
    this.view = view;
    this.id = id;
    if (typeof document !== 'undefined') document.querySelector('.content')?.scrollTo?.(0, 0);
  }

  open(id: string) {
    this.go('detail', id);
  }

  back(): boolean {
    const prev = this.stack.pop();
    if (prev) {
      this.view = prev.view;
      this.id = prev.id;
      return true;
    }
    if (this.view !== 'list') {
      this.view = 'list';
      this.id = null;
      return true;
    }
    return false;
  }
}

export const ui = new TeaUI();

/** Photos are downloaded at build time into public/tea/img (scripts/tea-photos.mjs), as Steep does. */
export const photoUrl = (asset: string) => `./tea/${asset}`;
