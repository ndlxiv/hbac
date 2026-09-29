import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env';

/** Far more boards than a 75-member club opens: a cap, so a leaked ticket cannot pile up connections. */
const MAX_SOCKETS = 500;

/**
 * The task board's live channel (Plan AJ 3.1): one object for the club, holding
 * every open board's WebSocket, each tagged with its member's id.
 *
 * The Worker checks the ticket and that the member is current, then hands the
 * upgrade here. A task write POSTs /push after it has committed and the change
 * goes to every board at once; POST /kick closes one member's sockets (locked,
 * or left the club). Hibernation API: between writes the object sleeps with its
 * sockets open, and the boards' "ping" is answered by the runtime without waking it.
 */
export class TaskHub extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/push') {
      const message = await request.text();
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.send(message);
        } catch {
          // A socket closing at this very moment: the others still get it.
        }
      }
      return new Response(null, { status: 204 });
    }
    if (request.method === 'POST' && url.pathname === '/kick') {
      for (const id of (url.searchParams.get('members') ?? '').split(',').filter(Boolean)) {
        for (const ws of this.ctx.getWebSockets(`m${id}`)) {
          try {
            ws.close(4003, 'revoked');
          } catch {
            // Already closing.
          }
        }
      }
      return new Response(null, { status: 204 });
    }
    const member = request.headers.get('X-Member') ?? '';
    if (request.headers.get('Upgrade') !== 'websocket' || !/^\d+$/.test(member)) return new Response('Expected a WebSocket', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Too many boards', { status: 429 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [`m${member}`]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** Boards only listen; anything they send besides the auto-answered ping is ignored. */
  async webSocketMessage(): Promise<void> {}

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, 'closing');
    } catch {
      // Already closed.
    }
  }
}
