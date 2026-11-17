/// <reference types="svelte" />
/// <reference types="vite/client" />
declare const __APP_VERSION__: string;
declare module '*.svg?raw' {
  const s: string;
  export default s;
}
