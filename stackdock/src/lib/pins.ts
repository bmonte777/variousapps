import { bridge } from './bridge.ts';
import { store } from './settings.svelte.ts';
import { renderStackPng } from './stackicon.ts';

/**
 * Creates (or refreshes) the taskbar shortcut for a stack. The shortcut opens StackDock
 * with the stack's ID, so clicking the taskbar icon opens that stack.
 * Throws with a readable message when Windows refuses.
 */
export async function pinStack(stackId: string): Promise<void> {
  const stack = store.s.stacks.find((s) => s.id === stackId);
  if (!stack) return;
  const png = renderStackPng(stack.color, stack.glyph);
  const path = await bridge.pinStack(stack.id, stack.name, png, stack.pinnedPath ?? null);
  stack.pinnedPath = path;
  store.saveNow();
}

/** Removes a stack's taskbar shortcut, if it has one. */
export async function unpinStack(stackId: string): Promise<void> {
  const stack = store.s.stacks.find((s) => s.id === stackId);
  if (!stack) return;
  if (stack.pinnedPath) await bridge.unpinStack(stack.pinnedPath);
  stack.pinnedPath = undefined;
  store.saveNow();
}
