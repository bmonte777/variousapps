// The Add recipe form (also Edit, and the form a pasted link or a Discover recipe fills in): the
// draft as you type, and the rules check run live on it (lib/draft.ts) with the ingredient table.

import { settings } from '../../../lib/settings.svelte';
import { checkDraft, emptyDraft, type Checked, type Draft } from './draft';
import { loadTable } from './foodsload';
import type { Table } from './foodtable';
import { mine } from './mine.svelte';

class Editor {
  draft: Draft = $state(emptyDraft('en'));
  /** the ingredient lines as one text (one per line) */
  ingText = $state('');
  /** the method as one text (one step per line) */
  stepText = $state('');
  table: Table | null = $state.raw(null);
  /** the recipe being edited (null: a new one) */
  editing: string | null = $state(null);

  async ensureTable() {
    if (!this.table) this.table = await loadTable();
  }
  /** A new recipe, or one to edit, or a draft from a pasted link. */
  start(src: { id?: string; draft?: Draft } = {}) {
    const rec = src.id ? mine.get(src.id) : undefined;
    const d: Draft = rec ? structuredClone($state.snapshot(rec.draft) as Draft) : src.draft ? structuredClone(src.draft) : emptyDraft(settings.lang);
    this.draft = d;
    this.editing = rec ? rec.r.id : null;
    this.ingText = d.items.map((i) => i.text).join('\n');
    this.stepText = d.steps.join('\n');
    void this.ensureTable();
  }
  /** The draft with the two text boxes read back into lines (hand-picked foods kept by line text). */
  current(): Draft {
    const d = $state.snapshot(this.draft) as Draft;
    const picks = new Map(d.items.filter((i) => i.food || i.srcN).map((i) => [i.text.trim(), i]));
    const items = this.ingText.split('\n').map((x) => x.trim()).filter(Boolean).map((text) => {
      const old = picks.get(text);
      return { text, ...(old?.food ? { food: old.food } : {}), ...(old?.srcN ? { srcN: old.srcN } : {}) };
    });
    return { ...d, items, steps: this.stepText.split('\n').map((x) => x.trim()).filter(Boolean) };
  }
  check(): Checked | null {
    return this.table ? checkDraft(this.table, this.current()) : null;
  }
  /** Pick a food of the table for a line the matcher did not know (or change the one it found). */
  pick(text: string, food: string | null) {
    const d = this.current();
    this.draft = { ...d, items: d.items.map((i) => (i.text === text ? { ...i, food } : i)) };
  }
  save(): string | null {
    const c = this.check();
    if (!c || !c.ok) return null;
    return mine.put(c, this.current());
  }
}

export const editor = new Editor();
