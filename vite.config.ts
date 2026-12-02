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
    rollupOptions: {
      output: {
        // Engines in their own files: a game update re-downloads only the small game code,
        // and players (or a portal's CDN) keep Phaser and Matter.js cached.
        manualChunks(id: string) {
          if (id.includes('node_modules/phaser')) return 'phaser';
          if (id.includes('node_modules/matter-js')) return 'matter';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
