/**
 * `modulepreload` for the screen being opened (Plan DL 2). Without it a direct load fetched the main script, ran it,
 * and only then learnt which files the screen needs. At build time the files of each route are read from Rollup's
 * bundle (what Vite's manifest would say) and written into the page as a small inline script, which adds the hints for
 * the address it is on. Only file names: no data, and the same page for every visitor. Its hash goes into the CSP with
 * the theme script's (scripts/patch-csp.mjs).
 *
 * Used by vite.config.ts only; nothing here runs in the app.
 */

/** Address pattern → the modules (under src/) that address renders. The first match wins. */
export const ROUTE_MODULES: ReadonlyArray<readonly [pattern: string, modules: readonly string[]]> = [
  ['^/news(/pages/[^/]+)?$', ['public/NewsListPage.tsx']],
  ['^/news/[^/]+$', ['public/NewsDetailPage.tsx']],
  ['^/hbaac$', ['public/CompetitionPage.tsx']],
  ['^/login$', ['pages/auth/LoginScreen.tsx']],
  ...(
    [
      ['^/portal$', 'pages/portal/Portal.tsx'],
      ['^/bills$', 'pages/bills/BillsPage.tsx'],
      ['^/create-bill$', 'pages/bills/CreateBill.tsx'],
      ['^/approvals$', 'pages/approvals/Approvals.tsx'],
      ['^/notifications$', 'pages/notifications/NotificationsPage.tsx'],
      ['^/tasks$', 'pages/tasks/TasksPage.tsx'],
      ['^/dashboard$', 'pages/stats/StatsPage.tsx'],
      ['^/members/[^/]+$', 'pages/members/MemberProfilePage.tsx'],
      ['^/docs$', 'pages/docs/DocsPage.tsx'],
      ['^/docs/new$', 'pages/docs/DocEditor.tsx'],
      ['^/docs/[^/]+/edit$', 'pages/docs/DocEditor.tsx'],
      ['^/docs/[^/]+$', 'pages/docs/DocPage.tsx'],
      ['^/posts$', 'pages/posts/PostsAdmin.tsx'],
      ['^/posts/(new|[^/]+/edit)$', 'pages/posts/PostEditorPage.tsx'],
      ['^/mail$', 'pages/mail/MailPage.tsx'],
      ['^/mail/[^/]+$', 'pages/mail/CampaignPage.tsx'],
      ['^/logs$', 'pages/logs/Logs.tsx'],
      ['^/generations$', 'pages/generations/GenerationsPage.tsx'],
      ['^/generations/new$', 'pages/generations/HandoverWizard.tsx'],
      ['^/events$', 'pages/events/EventsPage.tsx'],
      ['^/events/[^/]+$', 'pages/events/EventDetailPage.tsx'],
      ['^/events/[^/]+/present$', 'pages/events/PresentPage.tsx'],
      ['^/checkin/[^/]+$', 'pages/events/CheckInPage.tsx'],
    ] as const
  ).map(([pattern, module]) => [pattern, ['AppLayout.tsx', module]] as const),
];

/** What is needed of a chunk in Rollup's bundle. */
export interface BuiltChunk {
  type: string;
  fileName: string;
  isEntry?: boolean;
  imports?: string[];
  moduleIds?: string[];
}

export interface PreloadMap {
  /** File names under /assets/, each once. */
  f: string[];
  /** [pattern, indexes into f] */
  r: Array<[string, number[]]>;
}

/** The files each route needs beyond what the page already loads (the entry and what it imports). */
export function preloadMap(bundle: Record<string, BuiltChunk>, routes = ROUTE_MODULES): PreloadMap {
  const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
  const byName = new Map(chunks.map((c) => [c.fileName, c]));
  const closure = (start: BuiltChunk[], into = new Set<string>()): Set<string> => {
    for (const c of start) {
      if (into.has(c.fileName)) continue;
      into.add(c.fileName);
      closure((c.imports ?? []).flatMap((n) => byName.get(n) ?? []), into);
    }
    return into;
  };
  const loaded = closure(chunks.filter((c) => c.isEntry));
  const files: string[] = [];
  const index = (name: string) => {
    const short = name.replace(/^assets\//, '');
    const at = files.indexOf(short);
    return at >= 0 ? at : files.push(short) - 1;
  };
  const r = routes.map(([pattern, modules]): [string, number[]] => {
    const own = modules.map((module) => {
      const chunk = chunks.find((c) => c.moduleIds?.some((id) => id.replace(/\\/g, '/').endsWith(`/src/${module}`)));
      // A renamed screen must not silently lose its hint.
      if (!chunk) throw new Error(`route-preload: no chunk holds src/${module}`);
      return chunk;
    });
    return [pattern, [...closure(own)].filter((n) => !loaded.has(n)).map(index)];
  });
  return { f: files, r };
}

/** The inline script itself. */
export function preloadScript(map: PreloadMap): string {
  return `(function(m){var p=location.pathname.replace(/\\/+$/,'')||'/';for(var i=0;i<m.r.length;i++){if(new RegExp(m.r[i][0]).test(p)){m.r[i][1].forEach(function(n){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href='/assets/'+m.f[n];document.head.appendChild(l)});break}}})(${JSON.stringify(map).replace(/</g, '\\u003c')})`;
}
