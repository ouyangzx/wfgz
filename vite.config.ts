import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: {
    __IAA_ONLY__: 'true',
  },
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    minify: 'esbuild',
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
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
