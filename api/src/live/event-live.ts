import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env';

/** More screens than any event needs: a cap, so a leaked ticket cannot pile up connections. */
const MAX_SCREENS = 20;

/**
 * The live channel of one event (Plan T): the presentation screens' WebSockets.
 *
 * The Worker checks the ticket, then hands the upgrade to this object; a
 * check-in POSTs /push here and it is sent to every screen at once. Hibernation
 * API: between check-ins the object sleeps with its sockets kept open, so an
 * idle projector costs nothing. The screens' "ping" is answered by the runtime
 * (auto-response) without waking it.
 */
export class EventLive extends DurableObject<Env> {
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
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_SCREENS) return new Response('Too many screens', { status: 429 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** Screens only listen; anything they send besides the auto-answered ping is ignored. */
  async webSocketMessage(): Promise<void> {}

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, 'closing');
    } catch {
      // Already closed.
    }
  }
}
