import { existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { paths, publicPaths } from '../routes/paths';
import { preloadMap, preloadScript, ROUTE_MODULES, type BuiltChunk } from './route-preload';

const match = (path: string) => ROUTE_MODULES.find(([p]) => new RegExp(p).test(path))?.[1];

describe('route preload (Plan DL 2)', () => {
  it('names modules that exist', () => {
    for (const [, modules] of ROUTE_MODULES) for (const m of modules) expect(existsSync(new URL(`../${m}`, import.meta.url)), m).toBe(true);
  });

  it('covers every screen of the route table', () => {
    // The home page is in the entry bundle; the rest only redirect.
    const none = new Set<string>([publicPaths.home, paths.settings, paths.siteContent, paths.siteContentTab, paths.members]);
    for (const route of [...Object.values(publicPaths), ...Object.values(paths)]) {
      if (none.has(route)) continue;
      expect(match(route.replace(/:\w+/g, '7')), route).toBeDefined();
    }
  });

  it('tells apart addresses that look alike', () => {
    expect(match('/news/pages/2')).toEqual(['public/NewsListPage.tsx']);
    expect(match('/news/mot-bai')).toEqual(['public/NewsDetailPage.tsx']);
    expect(match('/docs/new')).toEqual(['AppLayout.tsx', 'pages/docs/DocEditor.tsx']);
    expect(match('/docs/quy-trinh')).toEqual(['AppLayout.tsx', 'pages/docs/DocPage.tsx']);
    expect(match('/generations/new')).toEqual(['AppLayout.tsx', 'pages/generations/HandoverWizard.tsx']);
  });

  const chunk = (fileName: string, moduleIds: string[], imports: string[] = [], isEntry = false): [string, BuiltChunk] =>
    [`assets/${fileName}`, { type: 'chunk', fileName: `assets/${fileName}`, moduleIds, imports: imports.map((i) => `assets/${i}`), isEntry }];
  const bundle = Object.fromEntries([
    chunk('index.js', ['/x/src/main.tsx'], ['react.js'], true),
    chunk('react.js', ['/x/node_modules/react/index.js']),
    chunk('page.js', ['/x/src/public/NewsDetailPage.tsx'], ['react.js', 'markdown.js']),
    chunk('markdown.js', ['/x/node_modules/react-markdown/index.js']),
  ]);
  const routes = [['^/news/[^/]+$', ['public/NewsDetailPage.tsx']]] as const;

  it('hints the screen and what it imports, not what the page already loads', () => {
    const map = preloadMap(bundle, routes);
    expect(map.r[0]![1].map((i) => map.f[i])).toEqual(['page.js', 'markdown.js']);
  });

  it('fails the build when a screen is in no chunk', () => {
    expect(() => preloadMap(bundle, [['^/x$', ['public/Gone.tsx']]])).toThrow(/Gone/);
  });

  it('adds the links for the address it runs on, and none elsewhere', () => {
    const run = (pathname: string) => {
      const added: Array<{ href?: string; rel?: string }> = [];
      runInNewContext(preloadScript(preloadMap(bundle, routes)), {
        location: { pathname },
        document: { createElement: () => ({}), head: { appendChild: (l: { href: string }) => added.push(l) } },
      });
      return added.map((l) => `${l.rel} ${l.href}`);
    };
    expect(run('/news/a/')).toEqual(['modulepreload /assets/page.js', 'modulepreload /assets/markdown.js']);
    expect(run('/')).toEqual([]);
  });
});
