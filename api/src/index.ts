import { liveEffectOf } from './live/effects';
import { pushStale } from './live/stale-push';
import { serveExport } from './domain/analytics';
import { ACTIONS, ACTION_NAMES, AVATAR_PATH_PREFIX, MEDIA_PATH_PREFIX, legacyPath, pathParams, type ActionName, type HttpMethod, type Me } from '@hbac/contract';
import { Hono, type Context } from 'hono';
import { routePath } from 'hono/route';
import { logEvent } from './db/log';
import type { LogLevel } from '@hbac/contract';
import { requireSession } from './domain/auth';
import type { Env } from './env';
import { AppError, badRequest as badRequestOf, forbidden } from './lib/errors';
import { multipartBody } from './lib/multipart';
import { handlers } from './routes/handlers';
import { runScheduled } from './scheduled';
import { receiveReply } from './domain/mail-replies';
import { edgeCached } from './edge-cache';
import { serveAvatar, serveMedia } from './media-serve';
import { needsMeta, renderShellWithMeta } from './seo';
import { robotsTxt, sitemapXml } from './sitemap';
import { withCacheControl } from './cache';
import { hostRedirect, looksLikeFile, withHsts, withSecurityHeaders } from './host';
import { verifyLiveTicket, verifyTasksTicket } from './lib/crypto';
import { liveEnabled, liveStub } from './live/push';
import { openTaskSocket, tasksLiveOn } from './live/task-push';
import { MAIL_ONLY_WRITES, billOfWrite, pushBillChanged } from './live/bill-push';

// The Durable Object class must be exported from the Worker's entry module.
export { EventLive } from './live/event-live';
export { TaskHub } from './live/task-hub';

/**
 * One Worker serves the SPA and the API.
 *
 * Same origin, so there is no CORS and none of the `Content-Type: text/plain`
 * trickery the Apps Script deployment needed to dodge a preflight it could not
 * answer.
 */
/** `member` is stashed on the context so the error handler can name who a
 *  rejected request came from. */
const app = new Hono<{ Bindings: Env; Variables: { member: Me | null } }>();

/** ctx.waitUntil when there is an execution context (not in plain tests). */
function deferOn(c: { executionCtx: { waitUntil(p: Promise<unknown>): void } }, work: Promise<unknown>): void {
  try {
    c.executionCtx.waitUntil(work);
  } catch {
    // No execution context: the work runs on its own.
  }
}

// http, www and (once enabled) the old workers.dev address move to the one
// canonical address. Production only: wrangler dev presents requests as
// http://<first route>, which would otherwise redirect to itself forever.
app.use('*', async (c, next) => {
  // Local development only is left alone: wrangler dev presents requests as http://<first route>.
  // Staging too gets https (it served plain http before) and HSTS.
  // Its security headers it gets all the same, so the end-to-end runs try every frame of the app under them.
  if (c.env.ENVIRONMENT === 'development') {
    await next();
    if (c.res.status === 101) return;
    c.res = withSecurityHeaders(c.res);
    return;
  }
  const url = new URL(c.req.url);
  const to = hostRedirect(url, c.req.method, c.env.ENVIRONMENT === 'production' ? c.env.CANONICAL_ORIGIN : undefined);
  if (to) return c.redirect(to, 301);
  await next();
  if (c.res.status === 101) return;
  c.res = withSecurityHeaders(withHsts(c.res, url));
});

/**
 * How long the Worker took over an API answer, in the browser's own tools (Network, Timing: "app")
 * (Plan CB). A slow screen can then be told apart: the Worker and D1 here, or the network around
 * them. Workers move their clock on at each I/O, so this counts the D1 round trips, which is the point.
 */
app.use('/api/*', async (c, next) => {
  const started = Date.now();
  await next();
  if (c.res.status === 101) return;
  if (!c.req.path.startsWith('/api/public/')) {
    // Hono merges earlier headers when replacing a response. Set the policy on the mutable result.
    c.res = new Response(c.res.body, c.res);
    c.res.headers.set('Cache-Control', 'private, no-store');
  }
  try {
    c.res.headers.set('Server-Timing', `app;dur=${Date.now() - started}`);
  } catch {
    // A public response with immutable headers keeps them.
  }
});

app.get('/api/health', (c) => c.json({ ok: true, environment: c.env.ENVIRONMENT }));

/**
 * Registers one route per contract action.
 *
 * Path parameters are filled from the leading arguments in declaration order;
 * whatever remains comes from the JSON body (POST/PATCH) or the `args` query
 * parameter (GET/DELETE). Because the table is the contract, a declared action
 * cannot be missing a route.
 */
for (const name of ACTION_NAMES) {
  const spec = ACTIONS[name];
  const params = pathParams(spec.path);
  const route = `/api${spec.path}`;

  const handle = async (c: any) => {
    // This request's own view of the bindings, plus a way to finish work after
    // responding (a check-in pushed to the projector must not delay the phone).
    const env: Env = {
      ...(c.env as Env),
      defer: (work) => {
        try {
          c.executionCtx.waitUntil(work);
        } catch {
          // No execution context (tests): the work runs on its own.
        }
      },
    };

    // Bearer token, not a positional argument — see the note in the contract.
    const header = c.req.header('Authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    /**
     * Resolve the session BEFORE checking the permission, and stash the
     * member as soon as it is known.
     *
     * Checking inside the session helper threw before the member reached the
     * context, so every refused request was logged against "Ẩn danh" — the
     * audit trail lost exactly the name it most needed.
     */
    let member: Me | null = null;
    if (spec.auth !== 'public') {
      member = await requireSession(env, token);
      c.set('member', member);

      // Anything other than 'session' names a permission.
      if (spec.auth !== 'session' && !member.permissions.includes(spec.auth)) {
        throw forbidden(`${member.fullName} thiếu quyền ${spec.auth} (${name})`);
      }
    }

    // Rebuild the positional argument list the handler expects.
    const args: unknown[] = params.map((p) => c.req.param(p));

    const rest = spec.args.slice(params.length);
    if (rest.length > 0) {
      const inQuery = spec.method === 'GET';
      if (inQuery) {
        const raw = c.req.query('args');
        const parsed = raw ? (JSON.parse(raw) as unknown[]) : [];
        args.push(...rest.map((_, i) => parsed[i]));
      } else {
        // Files come as multipart (Plan AM), everything else as JSON.
        const multipart = (c.req.header('Content-Type') ?? '').startsWith('multipart/form-data');
        const body = multipart
          ? await multipartBody(c.req.raw).catch((e) => {
              throw String(e).includes('UPLOAD_TOO_LARGE') ? badRequestOf('Tệp tải lên quá lớn.') : badRequestOf('Dữ liệu tải lên không hợp lệ.');
            })
          : ((await c.req.json().catch(() => ({}))) as Record<string, unknown>);
        args.push(...rest.map((key) => body[key]));
      }
    }

    const result = await (handlers[name as ActionName])(env, member, args);
    // Every write on a bill reaches the open screens of the people it concerns at once (Plan BM),
    // after the answer, never delaying or failing it.
    if (spec.method !== 'GET' && spec.path.startsWith('/bills')) {
      const billId = billOfWrite(name, args, result);
      if (billId) deferOn(c, pushBillChanged(env, billId, MAIL_ONLY_WRITES.has(name) ? 'mail' : 'money'));
    }
    // Everything else others read: the screens showing it read again (Plan LIVE, effects.ts lists every write).
    const effect = spec.method !== 'GET' ? liveEffectOf(name) : undefined;
    if (effect && 'topics' in effect) deferOn(c, pushStale(env, effect.topics));
    return c.json({ success: true, data: result ?? null });
  };

  // Registrars keyed by method, so adding a method to the contract fails here
  // loudly rather than silently skipping the route.
  const register: Record<HttpMethod, (path: string, h: typeof handle) => void> = {
    GET: (p, h) => app.get(p, h),
    POST: (p, h) => app.post(p, h),
    PATCH: (p, h) => app.patch(p, h),
    DELETE: (p, h) => app.delete(p, h),
  };
  // Public reads are the same for everyone: served from the edge for 60 s (Plan AE 2.1).
  const serve =
    spec.auth === 'public' && spec.method === 'GET'
      ? (c: any) => edgeCached(c.req.raw, { ttl: 60, defer: (w) => deferOn(c, w) }, () => handle(c))
      : handle;
  register[spec.method as HttpMethod](route, serve);
}

/**
 * Error boundary.
 *
 * Only AppError messages reach the client; anything else is a bug or an
 * infrastructure fault and returns a generic message while the detail goes to
 * the log. Same rule the Apps Script gateway had, enforced by type here.
 */
/**
 * Error boundary — and the place every failure gets recorded.
 *
 * Successes were already logged by the handlers; failures were not, so a
 * rejected login, a forbidden action or a refused payment confirmation left no
 * trace at all. Those are precisely the lines an audit log exists for, so they
 * are written here, once, for every path.
 *
 * Only AppError messages reach the client. Anything else is a bug or an
 * infrastructure fault: the client gets a generic message, the detail goes to
 * the log.
 */
app.onError(async (err, c) => {
  const where = `${c.req.method} ${c.req.path}`;
  const actor = c.get('member')?.fullName ?? 'Ẩn danh';

  if (err instanceof AppError) {
    // 4xx that indicate a blocked attempt (auth, permission, throttling) are
    // WARN — someone tried something they could not do. Plain validation
    // failures are INFO: expected, but still worth a trail.
    const level: LogLevel =
      err.status >= 500 ? 'ERROR' : [401, 403, 429].includes(err.status) ? 'WARN' : 'INFO';

    const detail = err.context ? `${where} → ${err.code} (${err.context})` : `${where} → ${err.code}`;
    try {
      await logEvent(c.env.DB, level, 'REQUEST_REJECTED', detail, actor);
    } catch {
      // Never let a logging failure replace the response.
    }
    return c.json(err.field ? { success: false, error: err.code, field: err.field } : { success: false, error: err.code }, err.status as never);
  }

  const route = routePath(c) || '*';
  // The class name only: a message from D1 can carry bound values (personal data).
  const detail = `${c.req.method} ${route}: ${err instanceof Error ? err.constructor.name : typeof err}`;
  console.error('UNHANDLED', detail);
  try {
    await logEvent(c.env.DB, 'ERROR', 'UNHANDLED', detail);
  } catch {
    // As above.
  }
  return c.json({ success: false, error: 'Đã xảy ra lỗi, vui lòng thử lại.' }, 500);
});

// Uploaded images: bytes from R2, not a JSON action, so registered by hand.
// Under /public/ with the other anonymous routes (see rules/public-surface.md).
// Content-addressed, so a stored copy is right forever (Plan AE 2.1).
app.on(['GET', 'HEAD'], `${MEDIA_PATH_PREFIX}*`, (c) =>
  edgeCached(c.req.raw, { ttl: 31_536_000, defer: (w) => deferOn(c, w) }, () => serveMedia(c.env, c.req.raw)));
// Member pictures (Plan AA): same R2-only route, own prefix and key shape. A
// short edge life, since a replaced or removed picture is deleted.
app.on(['GET', 'HEAD'], `${AVATAR_PATH_PREFIX}*`, (c) =>
  edgeCached(c.req.raw, { ttl: 3600, defer: (w) => deferOn(c, w) }, () => serveAvatar(c.env, c.req.raw)));

/**
 * The live channel of an event (Plan T): a WebSocket, so not a JSON action and
 * registered by hand. NOT public: it opens only with a ticket that
 * presentEvent (events.manage) issued for this very event, valid 2 minutes.
 * Upgraded requests are handed to the event's Durable Object.
 */
app.get('/api/live/events/:eventId', async (c) => {
  const eventId = Number(c.req.param('eventId'));
  if (c.req.header('Upgrade') !== 'websocket') return c.json({ success: false, error: 'Kênh cập nhật trực tiếp chỉ mở được từ ứng dụng.' }, 426);
  const ok = Number.isInteger(eventId) && eventId > 0 && (await verifyLiveTicket(c.env.AUTH_SECRET, c.req.query('ticket') ?? '', eventId));
  if (!ok) return c.json({ success: false, error: 'AUTH_INVALID' }, 401);
  if (!(await liveEnabled(c.env))) return c.json({ success: false, error: 'Kênh trực tiếp đang tắt.' }, 503);
  return liveStub(c.env, eventId).fetch(c.req.raw);
});

/**
 * The member's live channel (Plan AJ 3.1, app-wide since Plan AM): a WebSocket,
 * registered by hand like the events'. NOT public: it opens only with a ticket
 * getLiveTicket or listTasks gave (2 minutes), and the member must still be
 * able to sign in now. Current members also hear the board; alumni only their
 * own notifications. Upgraded requests go to the club's one TaskHub.
 */
const openLive = async (c: Context<{ Bindings: Env; Variables: { member: Me | null } }>) => {
  if (c.req.header('Upgrade') !== 'websocket') return c.json({ success: false, error: 'Kênh cập nhật trực tiếp chỉ mở được từ ứng dụng.' }, 426);
  const memberId = await verifyTasksTicket(c.env.AUTH_SECRET, c.req.query('ticket') ?? '');
  if (!memberId) return c.json({ success: false, error: 'AUTH_INVALID' }, 401);
  const row = await c.env.DB.prepare(
    `SELECT (SELECT status FROM members WHERE id = ? AND active = 1) AS status,
            (SELECT value FROM system_config WHERE key = 'TASKS_LIVE_ENABLED') AS live`,
  )
    .bind(memberId)
    .first<{ status: string | null; live: string | null }>();
  if (!row?.status) return c.json({ success: false, error: 'AUTH_INVALID' }, 401);
  if (!tasksLiveOn(c.env, row.live)) return c.json({ success: false, error: 'Kênh trực tiếp đang tắt.' }, 503);
  return openTaskSocket(c.env, c.req.raw, memberId, row.status === 'active');
};
app.get('/api/live/tasks', openLive);
app.get('/api/live', openLive);

/**
 * The tables for Looker Studio and Power BI (Plan U, part 3): CSV, so registered by hand. NOT public: each read needs
 * an export key (serveExport checks it, its holder and analytics.manage, and logs the use). Never cached at the edge.
 */
app.get('/api/export/:table', (c) => serveExport(c.env, c.req.raw, c.req.param('table')));

app.all('/api/*', (c) => c.json({ success: false, error: 'Không tìm thấy chức năng này. Tải lại trang rồi thử lại.' }, 404));

// For search engines: text, not JSON, so registered by hand (see sitemap.ts).
app.get('/robots.txt', (c) => robotsTxt(c.env, new URL(c.req.url)));
app.get('/sitemap.xml', (c) => sitemapXml(c.env, new URL(c.req.url)));

/**
 * Everything else is the SPA. Unknown paths return index.html so client-side
 * routes survive a hard refresh.
 */
app.get('*', async (c) => {
  const url = new URL(c.req.url);

  // Pages renamed to English (26/09/2026). A permanent redirect, so search
  // engines and link previews update the address they have stored.
  const renamed = legacyPath(url.pathname);
  if (renamed) return c.redirect(`${renamed}${url.search}`, 301);

  // Public pages get their title and social tags written in server-side, so a
  // shared link renders a real preview card instead of a blank one.
  if (needsMeta(url.pathname)) {
    const shellUrl = new URL(c.req.url);
    shellUrl.pathname = '/index.html';
    const shell = await c.env.ASSETS.fetch(new Request(shellUrl, c.req.raw));
    // The page is kept 60 s at the edge (Plan AE 2.1), keyed by the shell's own ETag as well, so
    // a page stored before a deploy is never served pointing at scripts that deploy removed.
    const build = shell.headers.get('ETag');
    if (shell.ok && build) return edgeCached(c.req.raw, { ttl: 60, variant: build, defer: (w) => deferOn(c, w) }, () => renderShellWithMeta(c.env, c.req.raw, shell));
    if (shell.ok) return renderShellWithMeta(c.env, c.req.raw, shell);
  }

  const res = await c.env.ASSETS.fetch(c.req.raw);
  if (res.status !== 404) return withCacheControl(url.pathname, res);
  // A file that is not there is not a page (looksLikeFile): never stored, so the next deploy's file is found.
  if (looksLikeFile(url.pathname)) {
    return new Response('Không tìm thấy tệp.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  }

  // Every other page is the member area, the sign-in screen or an unknown
  // address: the same empty shell, never worth a place in search results.
  const fallback = new URL(c.req.url);
  fallback.pathname = '/index.html';
  const shell = await c.env.ASSETS.fetch(new Request(fallback, c.req.raw));
  const out = new Response(shell.body, shell);
  out.headers.set('X-Robots-Tag', 'noindex');
  return out;
});

export default {
  fetch: app.fetch,

  /**
   * Cloudflare Email Routing (Plan CG 7): a reply to a campaign, filed under its recipient when its address
   * carries a good token, forwarded to the club either way. Never throws, so a reply never bounces.
   */
  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    await receiveReply(env, message);
  },

  /** Cron Triggers. Replaces the Apps Script time-based triggers. */
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runScheduled(event.cron, env));
  },
};
