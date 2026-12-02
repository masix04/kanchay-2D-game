/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the production build also works from a Laragon sub-folder,
  // e.g. http://localhost/my-games/desi-kanchay/dist/
  base: './',
  server: {
    port: 5173,
  },
  build: {
    target: 'es2022',
    // Phaser alone is ~1.2 MB minified; that is expected for this project.
    chunkSizeWarningLimit: 1600,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
