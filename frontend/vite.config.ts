import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { preloadMap, preloadScript, type BuiltChunk } from './src/build/route-preload';

/** Writes the per-route `modulepreload` script into the page (Plan DL 2, src/build/route-preload.ts). */
function preloadRoute(): Plugin {
  return {
    name: 'hbac-preload-route',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const children = preloadScript(preloadMap(ctx.bundle as unknown as Record<string, BuiltChunk>));
        return [{ tag: 'script', children, injectTo: 'head' as const }];
      },
    },
  };
}

/**
 * Preloads the body font's Latin and Vietnamese files (Plan AE 2.3). Without
 * it the browser finds them only after the stylesheet is parsed and text is
 * laid out, one more round trip before the real font shows.
 */
function preloadFont(): Plugin {
  return {
    name: 'hbac-preload-font',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const files = Object.keys(ctx.bundle ?? {}).filter((f) => /plus-jakarta-sans-(latin|vietnamese)-wght-normal-[\w-]+\.woff2$/.test(f));
        return files.map((f) => ({ tag: 'link', attrs: { rel: 'preload', href: `/${f}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' as const }));
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), preloadFont(), preloadRoute()],
  build: {
    outDir: 'dist',
    // Fonts stay files: a small subset inlined as base64 would weigh on the first CSS every visitor loads.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    sourcemap: true,
    // Split the vendor half out so a UI change does not invalidate React in
    // every returning member's cache.
    rollupOptions: {
      output: {
        // Plan DL 5: a screen was 20 or so files of 1 to 2 KB (shared helpers, one icon each), every one a request
        // on a phone. Chunks under this many bytes are folded into one that imports them (more, and the entry grows past its budget).
        // 2800, not 3000 (Plan DN): a shared chunk of money and date helpers just under 3000 was folded into the entry,
        // 1.3 KB more for every visitor; at 2800 the entry is smaller than before and the files as many.
        experimentalMinChunkSize: 2800,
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
          // Icons are not grouped (Plan AE 1.1): a shared `icons` chunk put every
          // member-area icon in front of every visitor. Each icon now lands in
          // the chunk that uses it.
          // The TIFF decoder for browsers that cannot read scans (Plan W):
          // loaded only when such a file is picked.
          if (/node_modules\/(utif|pako)\//.test(id)) return 'tiff';
          // Callouts belong to documents. Keep them out of the Markdown shared with public news.
          if (/node_modules\/(remark-directive|mdast-util-directive|micromark-extension-directive)\//.test(id)) {
            return 'markdown-directives';
          }
          // Tables and checklists (GFM) are for club documents only; the news
          // article does not use them, so they are their own small chunk
          // rather than weight added to the shared markdown one.
          if (/node_modules\/(remark-gfm|mdast-util-gfm|micromark-extension-gfm|mdast-util-find-and-replace|mdast-util-to-markdown|markdown-table)/.test(id)) {
            return 'markdown-gfm';
          }
          // react-markdown pulls in the whole unified/remark pipeline (~170 kB).
          // Only the article page and the editor preview render Markdown, and
          // both are lazy, so the landing page never downloads this.
          if (/node_modules\/(react-markdown|remark|rehype|unified|mdast|micromark|hast|vfile|unist|bail|trough|devlop|decode-named|character-entities|property-information|space-separated|comma-separated|html-void|zwitch|longest-streak|ccount|escape-string-regexp|markdown-table|estree|is-plain-obj|extend)/.test(id)) {
            return 'markdown';
          }
          return undefined;
        },
      },
    },
  },
  server: { port: 8000, host: '127.0.0.1' },
});
