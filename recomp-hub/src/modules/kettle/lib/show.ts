// Recomp Hub: Kettle's engines keep producing English (that is what is stored and synced, exactly as
// in the standalone app); these show it in the language chosen in Settings.
import { tx } from '../../../lib/tr.svelte';
import { loadLabel } from './equipment';

/** loadLabel(), translated for the screen. */
export function tLoad(...a: Parameters<typeof loadLabel>): string {
  return tx(loadLabel(...a));
}
export { tx };
