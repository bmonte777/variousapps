// The Workouts module's screen state (Kettle's ui, inside Recomp Hub). The look, Day/Night,
// layout width and messages are the hub's.

import { ui as hub } from '../../../lib/ui.svelte';
import type { SessionPlan } from './models';
import type { Mode } from './settings.svelte';

export type View =
  | 'today'
  | 'plan'
  | 'train'
  | 'preview'
  | 'library'
  | 'exercise'
  | 'exercise-edit'
  | 'progress'
  | 'session'
  | 'body'
  | 'equipment'
  | 'settings'
  | 'programme-new'
  | 'programme'
  | 'more';

export interface Route {
  view: View;
  id?: string;
}

export interface Draft {
  plan: SessionPlan;
  seed: string;
  templateId?: string;
  programmeId?: string;
  programmeWeek?: number;
  programmeDay?: number;
  planId?: string;
}

const TOP: View[] = ['today', 'plan', 'train', 'library', 'progress', 'body', 'equipment', 'settings', 'more'];

class UI {
  route: Route = $state({ view: 'today' });
  stack: Route[] = [];
  draft = $state<Draft | null>(null);
  playing = $state(false);

  get wide() {
    return hub.wide;
  }
  get night() {
    return hub.night;
  }
  get theme() {
    return hub.theme;
  }

  go(view: View, id?: string) {
    if (this.route.view === view && this.route.id === id) return;
    if (TOP.includes(view)) this.stack = [];
    else this.stack.push({ ...this.route });
    this.route = { view, id };
    if (typeof window !== 'undefined') document.querySelector('.content')?.scrollTo?.(0, 0);
  }

  back(): boolean {
    const prev = this.stack.pop();
    if (prev) {
      this.route = prev;
      return true;
    }
    if (this.route.view !== 'today') {
      this.route = { view: 'today' };
      return true;
    }
    return false;
  }

  say(text: string, kind: 'info' | 'ok' | 'error' = 'info') {
    hub.say(text, kind);
  }

  setMode(m: Mode) {
    hub.setMode(m);
  }

  cycleMode() {
    hub.cycleMode();
  }
}

export const ui = new UI();
