/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { BRAND } from './src/config/brand';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/** The colours the phone shows around the game while it starts (status bar, launch screen). */
const THEME_COLOR = '#3b2a1a';
const LAUNCH_BACKGROUND = '#4a321d';

/**
 * Brings the name from src/config/brand.ts into the files that are not code:
 *  - index.html: %BRAND_TITLE%, %BRAND_SUBTITLE%, %BRAND_URDU%, %BRAND_DESCRIPTION%, %APP_VERSION%
 *    (the splash screen is plain HTML, so it paints before any script has loaded);
 *  - manifest.webmanifest: lets players add the game to their home screen, where it
 *    opens full screen like an installed app.
 */
function brand(): Plugin {
  const values: Record<string, string> = {
    BRAND_TITLE: BRAND.title,
    BRAND_SUBTITLE: BRAND.subtitle,
    BRAND_URDU: BRAND.urdu,
    BRAND_DESCRIPTION: BRAND.description,
    APP_VERSION: version,
    THEME_COLOR,
  };
  const manifest = JSON.stringify(
    {
      name: `${BRAND.title} — ${BRAND.subtitle}`,
      short_name: BRAND.shortName,
      description: BRAND.description,
      // Relative, so the game works from any folder (a portal sub-path, Laragon, an S3 prefix).
      id: './',
      start_url: './',
      scope: './',
      display: 'fullscreen',
      display_override: ['fullscreen', 'standalone'],
      orientation: 'any',
      background_color: LAUNCH_BACKGROUND,
      theme_color: THEME_COLOR,
      categories: ['games'],
      icons: [
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  );
  const escape = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  return {
    name: 'desi-kanchay-brand',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html.replace(/%(BRAND_[A-Z]+|APP_VERSION|THEME_COLOR)%/g, (match, key: string) =>
          key in values ? escape(values[key]) : match,
        ),
    },
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(manifest);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest });
    },
  };
}

export default defineConfig({
  // Relative base so the production build works from any folder: a Laragon sub-folder
  // (http://localhost/my-games/desi-kanchay/dist/), an S3 prefix, or a portal page.
  base: './',
  plugins: [brand()],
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
