import type { LiveMessage } from '@hbac/contract';
import { useEffect, useRef, useState } from 'react';
import { parseLive, reconnectDelay } from './present-live';

/** A ping this often; no pong within PONG_WAIT_MS means the connection is dead. Same as the projector's. */
const PING_MS = 10_000;
const PONG_WAIT_MS = 5_000;

/**
 * Listens to an event's live channel (Plan AE 4.2) with the ticket the latest
 * report carried. Same rules as the projector (PresentPage): a ping every 10 s,
 * dropped at once without a pong, reconnect with backoff, `onReconnect` to
 * catch up. The ticket lives 2 minutes and every read of the report brings a
 * fresh one, so a reconnect always has a valid ticket. Returns whether the
 * channel is up; while it is not, the page keeps polling as before.
 */
export function useLiveChannel(eventId: number, ticket: string | null | undefined, onMessage: (m: LiveMessage) => void, onReconnect: () => void): boolean {
  const [live, setLive] = useState(false);
  const latest = useRef({ ticket, onMessage, onReconnect });
  latest.current = { ticket, onMessage, onReconnect };
  const hasTicket = Boolean(ticket);

  useEffect(() => {
    if (!hasTicket || !(eventId > 0)) return;
    let stopped = false;
    let socket: WebSocket | null = null;
    let attempt = 0;
    let retry = 0;
    let ping = 0;
    let pongDue = 0;

    const drop = (ws: WebSocket) => {
      if (socket !== ws) return;
      socket = null;
      window.clearInterval(ping);
      window.clearTimeout(pongDue);
      setLive(false);
      try {
        ws.close();
      } catch {
        // Already closing.
      }
      if (!stopped) retry = window.setTimeout(connect, reconnectDelay(attempt++));
    };
    const connect = () => {
      retry = 0;
      const t = latest.current.ticket;
      if (stopped || socket || !t) return;
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live/events/${eventId}?ticket=${encodeURIComponent(t)}`);
      socket = ws;
      ws.onopen = () => {
        const reconnected = attempt > 0;
        attempt = 0;
        setLive(true);
        ping = window.setInterval(() => {
          ws.send('ping');
          pongDue = window.setTimeout(() => drop(ws), PONG_WAIT_MS);
        }, PING_MS);
        if (reconnected) latest.current.onReconnect();
      };
      ws.onmessage = (e) => {
        if (e.data === 'pong') return window.clearTimeout(pongDue);
        const msg = parseLive(e.data);
        if (msg) latest.current.onMessage(msg);
      };
      ws.onclose = () => drop(ws);
    };
    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      if (socket) {
        const ws = socket;
        socket = null;
        window.clearInterval(ping);
        window.clearTimeout(pongDue);
        ws.close();
      }
      setLive(false);
    };
  }, [eventId, hasTicket]);

  return live;
}
