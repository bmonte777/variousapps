// The recipe library as the app shows it: the built-in recipes (built by scripts/recipes/build.ts;
// refreshed by the "Refresh recipe library" workflow, never at app build time) and, after them,
// your own and the saved Discover recipes kept on this device (lib/lib.svelte.ts).
export { imgUrl, LIB, onDevice, recipeById } from './lib.svelte';
