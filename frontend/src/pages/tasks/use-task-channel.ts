import type { TaskLiveMessage } from '@hbac/contract';
import { useEffect, useRef, useState } from 'react';
import { parseTaskLive } from '../../lib/task-changes';
import { reconnectDelay } from '../events/present-live';

/** A ping this often; no pong within PONG_WAIT_MS means the connection is dead. Same as the projector's. */
const PING_MS = 10_000;
const PONG_WAIT_MS = 5_000;

/**
 * The task board's live channel (Plan AJ 3.4), with the ticket the latest
 * board read carried. Same rules as the event channels: a ping every 10 s,
 * dropped at once without a pong (onclose never comes while the network is
 * down), reconnect with backoff plus up to a second of spread, so a deploy that
 * drops every board does not bring them all back in the same instant.
 * `down` runs when the socket drops (the page reads the board: a catch-up, and
 * a fresh ticket for the next try); `up` each time it opens (a cheap check for
 * anything written before the socket was there to hear it).
 * Returns whether the channel is up.
 */
export function useTaskChannel(
  ticket: string | null | undefined,
  on: { message: (m: TaskLiveMessage) => void; down: () => void; up: () => void },
): boolean {
  const [live, setLive] = useState(false);
  const latest = useRef({ ticket, on });
  latest.current = { ticket, on };
  const hasTicket = Boolean(ticket);

  useEffect(() => {
    if (!hasTicket) return;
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
      if (stopped) return;
      latest.current.on.down();
      retry = window.setTimeout(connect, reconnectDelay(attempt++) + Math.random() * 1000);
    };
    const connect = () => {
      retry = 0;
      const t = latest.current.ticket;
      if (stopped || socket || !t) return;
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live/tasks?ticket=${encodeURIComponent(t)}`);
      socket = ws;
      ws.onopen = () => {
        attempt = 0;
        setLive(true);
        ping = window.setInterval(() => {
          ws.send('ping');
          pongDue = window.setTimeout(() => drop(ws), PONG_WAIT_MS);
        }, PING_MS);
        // Whatever changed between the last read and now (a drop, or just the time to connect) is read now.
        latest.current.on.up();
      };
      ws.onmessage = (e) => {
        if (e.data === 'pong') return window.clearTimeout(pongDue);
        const msg = parseTaskLive(e.data);
        if (msg) latest.current.on.message(msg);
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
  }, [hasTicket]);

  return live;
}
