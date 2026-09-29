import type { AppLiveMessage } from '@hbac/contract';
import { useEffect, useRef, useState } from 'react';
import { parseAppLive } from '../lib/live-notify';
import { reconnectDelay } from '../pages/events/present-live';

/** A ping this often; no pong within PONG_WAIT_MS means the connection is dead. Same as the projector's. */
const PING_MS = 10_000;
const PONG_WAIT_MS = 5_000;
/** The channel switched off (no ticket): look again this much later, not in a tight loop. */
const OFF_RETRY_MS = 5 * 60_000;

/**
 * The member's own live channel (Plan AM; the board's since Plan AJ): one
 * WebSocket for the whole app while signed in. A fresh ticket is asked for at
 * every (re)connect, so an expired one never blocks a reconnect. A ping every
 * 10 s, dropped at once without a pong (onclose never comes while the network
 * is down), reconnect with backoff plus up to a second of spread, so a deploy
 * that drops every member does not bring them all back in the same instant.
 * `down` runs when the socket drops, `up` each time it opens (both: read what
 * may have been missed). Returns whether the channel is up.
 */
export function useLiveSocket(
  enabled: boolean,
  on: { ticket: () => Promise<string | null>; message: (m: AppLiveMessage) => void; down: () => void; up: () => void },
): boolean {
  const [live, setLive] = useState(false);
  const latest = useRef(on);
  latest.current = on;

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let socket: WebSocket | null = null;
    let attempt = 0;
    let retry = 0;
    let ping = 0;
    let pongDue = 0;

    const later = (ms: number) => {
      window.clearTimeout(retry);
      retry = window.setTimeout(() => void connect(), ms);
    };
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
      latest.current.down();
      later(reconnectDelay(attempt++) + Math.random() * 1000);
    };
    const connect = async () => {
      if (stopped || socket) return;
      let ticket: string | null;
      try {
        ticket = await latest.current.ticket();
      } catch {
        // Offline, or the server is unreachable: try again like a dropped socket.
        if (!stopped) later(reconnectDelay(attempt++) + Math.random() * 1000);
        return;
      }
      if (stopped || socket) return;
      if (!ticket) return later(OFF_RETRY_MS);
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live?ticket=${encodeURIComponent(ticket)}`);
      socket = ws;
      ws.onopen = () => {
        attempt = 0;
        setLive(true);
        ping = window.setInterval(() => {
          ws.send('ping');
          pongDue = window.setTimeout(() => drop(ws), PONG_WAIT_MS);
        }, PING_MS);
        // Whatever changed between the last read and now (a drop, or just the time to connect) is read now.
        latest.current.up();
      };
      ws.onmessage = (e) => {
        if (e.data === 'pong') return window.clearTimeout(pongDue);
        const msg = parseAppLive(e.data);
        if (msg) latest.current.message(msg);
      };
      ws.onclose = () => drop(ws);
    };
    void connect();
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
  }, [enabled]);

  return live;
}
