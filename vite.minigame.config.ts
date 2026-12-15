import { defineConfig } from 'vite';

/**
 * Dedicated Zero-DOM Native Mini-Game Build Configuration (WeChat / Douyin 9:16 Portrait · Pure IAA).
 *
 * - Entry: `src/main-minigame.ts` (completely excludes 330KB DOM UI & CSS)
 * - Compile-time defines:
 *     `__IAA_ONLY__: 'true'`        -> Tree-shakes all dormant IAP SKUs/copy out of main bundle
 *     `__MINIGAME_NATIVE__: 'true'` -> Tree-shakes EffectComposer / UnrealBloomPass / RoomEnvironment / GLTFLoader
 * - Output: split CJS chunks (< 700 KB each, 0 Vite chunk-size warnings) required cleanly by `dist-minigame/game.js`
 */
export default defineConfig({
  base: './',
  publicDir: 'public',
  define: {
    __IAA_ONLY__: 'true',
    __MINIGAME_NATIVE__: 'true',
  },
  build: {
    target: 'es2020',
    outDir: 'dist-minigame-bundle',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    minify: 'esbuild',
    cssCodeSplit: false,
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      input: 'src/main-minigame.ts',
      output: {
        format: 'cjs',
        entryFileNames: 'minigame-entry.js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames: 'assets/[name][extname]',
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('node_modules/three')) {
            return 'vendor-three';
          }
          if (norm.includes('/src/xianxia/meta/') || norm.includes('/src/platform/')) {
            return 'game-meta';
          }
          if (norm.includes('/src/xianxia/render/')) {
            return 'game-vfx';
          }
          return undefined;
        },
      },
    },
  },
});
