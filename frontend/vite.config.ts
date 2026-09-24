import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: true,
    // Split the vendor half out so a UI change does not invalidate React in
    // every returning member's cache.
    rollupOptions: {
      output: {
        /**
         * Function form rather than the object map: with the object form,
         * adding the charts entry made Rollup fold React into the main bundle
         * (the react chunk came out at 0.04 kB). Matching on the resolved
         * module path is unambiguous.
         */
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // Recharts and its d3 dependencies: ~150 kB gzipped, used only by
          // the admin-only Dashboard, which is a lazy route. Members never
          // download this.
          if (/node_modules\/(recharts|d3-|victory-|internmap|delaunator|robust-predicates)/.test(id)) {
            return 'charts';
          }
          // Split the framework out so a UI change does not invalidate it in
          // every returning member's cache.
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (id.includes('node_modules/lucide-react/')) return 'icons';
          return undefined;
        },
      },
    },
  },
  server: { port: 8000, host: '127.0.0.1' },
});
