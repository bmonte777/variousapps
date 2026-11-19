import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  base: './',
  clearScreen: false,
  server: { port: 5174, strictPort: true },
  worker: { format: 'es' },
  define: { __APP_VERSION__: JSON.stringify(process.env.SO_VERSION || '1.0.dev') },
  build: {
    target: 'es2022',
    outDir: 'dist',
    chunkSizeWarningLimit: 6000,
    sourcemap: false,
  },
});
