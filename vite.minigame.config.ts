import path from 'node:path';
import { defineConfig } from 'vite';

const stubRoot = path.resolve(__dirname, 'src/platform/nativeStubs');

/**
 * Dedicated Zero-DOM Native Mini-Game Build Configuration (WeChat / Douyin 9:16 Portrait · Pure IAA).
 *
 * - Entry: `src/main-minigame.ts` (completely excludes 330KB DOM UI & CSS)
 * - Compile-time defines:
 *     `__IAA_ONLY__: 'true'`        -> Tree-shakes all dormant IAP SKUs/copy out of main bundle
 *     `__MINIGAME_NATIVE__: 'true'` -> Tree-shakes EffectComposer / UnrealBloomPass / RoomEnvironment / GLTFLoader
 * - Native Stub Plugin: strips Web-only UI-less stores (Compendium / Artifacts / Dungeons) from main bundle
 * - Output: split CJS chunks (< 700 KB each, 0 Vite chunk-size warnings) required cleanly by `dist-minigame/game.js`
 */
export default defineConfig({
  base: './',
  publicDir: 'public',
  plugins: [
    {
      name: 'wanfa-native-stub-pruner',
      enforce: 'pre',
      resolveId(source, importer) {
        if (!importer) return null;
        if (source.endsWith('/core/compendium') || source === './compendium') {
          return path.join(stubRoot, 'compendiumStub.ts');
        }
        if (source.endsWith('/core/feelTelemetry') || source === './feelTelemetry') {
          return path.join(stubRoot, 'feelTelemetryStub.ts');
        }
        if (source.endsWith('/core/dantianCircuit') || source === './dantianCircuit') {
          return path.join(stubRoot, 'dantianCircuitStub.ts');
        }
        if (source.endsWith('/meta/artifacts') || source === './artifacts') {
          return path.join(stubRoot, 'artifactsStub.ts');
        }
        if (source.endsWith('/meta/dungeons') || source === './dungeons') {
          return path.join(stubRoot, 'dungeonsStub.ts');
        }
        return null;
      },
    },
  ],
  define: {
    __IAA_ONLY__: 'true',
    __MINIGAME_NATIVE__: 'true',
  },
  esbuild: {
    drop: ['debugger'],
    legalComments: 'none',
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
