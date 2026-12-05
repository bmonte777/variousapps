import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  base: './',
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  define: { __APP_VERSION__: JSON.stringify(process.env.MM4_VERSION || '0.1.dev') },
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 4000, sourcemap: false },
  test: { include: ['tests/**/*.test.ts'] },
});
