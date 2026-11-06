import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  base: './',
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  define: { __APP_VERSION__: JSON.stringify(process.env.PB_VERSION || process.env.PROPBLUR_VERSION || '1.0.dev') },
  build: {
    target: 'es2022',
    outDir: 'dist',
    chunkSizeWarningLimit: 4000,
    sourcemap: false,
  },
});
