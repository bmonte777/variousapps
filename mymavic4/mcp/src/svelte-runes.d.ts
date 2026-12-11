// Lets tsc read the app's .svelte.ts files for their types (the MCP never runs them).
declare function $state<T>(v: T): T;
declare namespace $state { function snapshot<T>(v: T): T; }
declare function $derived<T>(v: T): T;
